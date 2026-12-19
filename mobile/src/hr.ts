// The hiring chat with Harper from HR. Ported from the web app's
// src/hr.ts; here the chat is kept in the phone's database instead of the
// browser's storage.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { normalizeAvatar } from '../../shared/avatar';
import {
  DEFAULT_CLAUDE_MODEL,
  HR_CHAT_ID,
  HR_NAME,
  fallbackBrief,
  hrMessageText,
  type AvatarConfig,
  type Bot,
  type BotInput,
  type Candidate,
  type HrTurn,
  type Message,
  type Provider,
  type Room,
  type RoomInput,
} from '../../shared/types';
import { randomAvatar } from './core/avatar';
import * as db from './core/db';
import { ApiError, sendToHr } from './core/engine';
import { uuid } from './core/id';

/** How HR looks. HR is built in, so this is fixed rather than stored. */
export const HR_AVATAR: AvatarConfig = { character: 'scholar', color: '#9b6fd6' };

/** HR in the shape of a teammate, for the places that draw one (the desk, the chat list). */
export const HR_BOT: Bot = {
  id: HR_CHAT_ID,
  name: HR_NAME,
  role: 'HR · Hiring',
  personality: '',
  avatar: HR_AVATAR,
  providerId: null,
  model: '',
  effort: 'medium',
  resume: null,
  createdAt: 0,
  lastMessage: null,
};

/** A candidate on offer in the hiring chat. */
export interface HrOption {
  candidate: Candidate;
  /** The look the candidate will have if hired. */
  avatar: AvatarConfig;
  /** The teammate this candidate became, once hired. */
  hiredId: string | null;
}

/** What HR has said in one message: text, then candidates, then closing text. */
export interface HrSaid {
  content: string;
  /** The candidates HR proposed in this message, if any. */
  options: HrOption[];
  /** The task force name when the candidates are a team to hire together; null when they are alternatives. */
  team: string | null;
  /** What HR will tell a team when their task force opens; '' for alternatives, or if HR wrote none. */
  brief: string;
  /** What HR wrote after the candidates, such as a closing question. */
  closing: string;
}

/** A message in the hiring chat. */
export interface HrMessage extends HrSaid {
  id: string;
  role: 'user' | 'assistant';
  /** The task force made for the team in this message, once two of them are hired. */
  roomId: string | null;
  /** True once HR has briefed the team in their task force, which happens once. */
  briefed: boolean;
  note: Message['note'];
  createdAt: number;
}

/** The provider and model HR thinks with. A new hire starts with the same ones. */
export interface HrBrain {
  providerId: string | null;
  model: string;
}

/** The parts of the office the hiring chat reads and changes. */
export interface HrOffice {
  providers: Provider[];
  bots: Bot[];
  rooms: Room[];
  hire: (input: BotInput) => Promise<Bot>;
  createRoom: (input: RoomInput) => Promise<Room>;
  updateRoom: (id: string, input: RoomInput) => Promise<void>;
}

export interface Hr {
  messages: HrMessage[];
  /** The reply HR is writing right now; undefined when it is not writing. */
  reply: HrSaid | undefined;
  error: string | null;
  brain: HrBrain;
  setBrain: (brain: HrBrain) => void;
  /** Resolves false if the message never got going. */
  send: (content: string) => Promise<boolean>;
  stop: () => void;
  /** Forget the hiring chat and start a new one. */
  reset: () => void;
  /** Give a candidate in a message a new random look. */
  shuffleLook: (messageId: string, index: number) => void;
  /** Give a candidate in a message a look picked by hand. */
  setLook: (messageId: string, index: number, avatar: AvatarConfig) => void;
  /**
   * Hire one candidate. They start with the same provider and model as HR.
   * When the candidate is part of a team and a second member is now hired,
   * the team's task force is made or updated too, and `roomId` names it.
   * `brief` is set when this hire completed the team: it is what HR should
   * now say in the task force to start the work.
   */
  hire: (messageId: string, index: number) => Promise<{ botId: string; team: boolean; roomId: string | null; brief: string | null }>;
  /**
   * Hire everyone in a team who is not hired yet. Resolves with their task
   * force's id, and the brief HR should open it with (null if the task force
   * was already briefed, or the user has started talking there).
   */
  hireTeam: (messageId: string) => Promise<{ roomId: string; brief: string | null } | null>;
}

const STORE_KEY = 'hr';

interface Stored {
  messages: HrMessage[];
  brain: HrBrain | null;
}

/** Bring a saved message up to date: older chats kept one candidate per message. */
function upgrade(saved: HrMessage & { candidate?: Candidate | null; avatar?: AvatarConfig | null }): HrMessage {
  const { candidate, avatar, ...message } = saved;
  const options = Array.isArray(message.options) ? message.options : candidate ? [{ candidate, avatar: avatar ?? randomAvatar(), hiredId: null }] : [];
  return {
    ...message,
    // A candidate saved with an older look (a person or a cat) gets a character.
    options: options.map((option, index) => ({ ...option, avatar: normalizeAvatar(option.avatar, `${message.id}${index}`) })),
    team: message.team ?? null,
    brief: message.brief ?? '',
    closing: message.closing ?? '',
    roomId: message.roomId ?? null,
    briefed: message.briefed ?? false,
  };
}

/** The brain to use: the saved choice if it still exists, otherwise a sensible default. */
function resolveBrain(saved: HrBrain | null, providers: Provider[], bots: Bot[]): HrBrain {
  const chosen = providers.find((provider) => provider.id === saved?.providerId);
  if (chosen && saved) return saved;
  const provider = providers[0];
  if (!provider) return { providerId: null, model: '' };
  if (provider.kind === 'anthropic') return { providerId: provider.id, model: DEFAULT_CLAUDE_MODEL };
  // Other providers have no default model; borrow the one a teammate already uses.
  const colleague = [...bots].reverse().find((bot) => bot.providerId === provider.id && bot.model);
  return { providerId: provider.id, model: colleague?.model ?? '' };
}

function toTurns(messages: HrMessage[]): HrTurn[] {
  return messages.map((message) => ({
    role: message.role,
    // HR sees the candidates it wrote earlier, in the form it wrote them.
    content: hrMessageText({ ...message, candidates: message.options.map((option) => option.candidate) }),
  }));
}

/** A random look that no candidate beside it has, so the people in one proposal are easy to tell apart. */
function freshLook(beside: HrOption[]): AvatarConfig {
  let look = randomAvatar();
  for (let tries = 0; tries < 12 && beside.some((option) => option.avatar.character === look.character); tries++) look = randomAvatar();
  return look;
}

/** The hiring chat with HR: its messages and the actions that change them. */
export function useHr(office: HrOffice): Hr {
  const [loaded, setLoaded] = useState(false);
  const [messages, setMessages] = useState<HrMessage[]>([]);
  const [savedBrain, setSavedBrain] = useState<HrBrain | null>(null);
  const [reply, setReply] = useState<HrSaid | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const controller = useRef<AbortController | null>(null);
  /** Goes up each time the chat is started over, so a reply to the old chat is not added to the new one. */
  const chatNumber = useRef(0);
  // The latest values, for callbacks that outlive a render.
  const messagesRef = useRef(messages);
  const officeRef = useRef(office);
  officeRef.current = office;
  /** Hires run one after another, so two at once cannot each make a task force. */
  const hiring = useRef<Promise<unknown>>(Promise.resolve());

  /** Change the messages. Goes through the ref so that a callback sees its own changes at once. */
  const change = useCallback((next: (list: HrMessage[]) => HrMessage[]) => {
    messagesRef.current = next(messagesRef.current);
    setMessages(messagesRef.current);
  }, []);

  const brain = useMemo(() => resolveBrain(savedBrain, office.providers, office.bots), [savedBrain, office.providers, office.bots]);
  const brainRef = useRef(brain);
  brainRef.current = brain;

  useEffect(() => {
    let current = true;
    db.getStored(STORE_KEY)
      .then((raw) => {
        if (!current || !raw) return;
        const stored = JSON.parse(raw) as Partial<Stored>;
        change(() => (Array.isArray(stored.messages) ? stored.messages.map(upgrade) : []));
        setSavedBrain(stored.brain ?? null);
      })
      .catch(() => {})
      .finally(() => current && setLoaded(true));
    return () => {
      current = false;
    };
  }, [change]);

  useEffect(() => {
    if (!loaded) return;
    void db.setStored(STORE_KEY, JSON.stringify({ messages, brain: savedBrain } satisfies Stored)).catch(() => {});
  }, [loaded, messages, savedBrain]);

  const send = useCallback(
    async (content: string) => {
      const { providerId, model } = brainRef.current;
      if (controller.current || !providerId || !model.trim()) return false;
      const abort = new AbortController();
      controller.current = abort;
      const chat = chatNumber.current;

      const mine: HrMessage = {
        id: uuid(),
        role: 'user',
        content,
        options: [],
        team: null,
        brief: '',
        closing: '',
        roomId: null,
        briefed: false,
        note: null,
        createdAt: Date.now(),
      };
      change((list) => [...list, mine]);
      const said: HrSaid = { content: '', options: [], team: null, brief: '', closing: '' };
      setReply({ ...said });
      setError(null);

      let reached = false;
      let finished = false;

      const keep = (note: Message['note']) => {
        if (finished) return;
        finished = true;
        if ((!said.content && !said.closing && said.options.length === 0) || chat !== chatNumber.current) return;
        // A team needs at least two people; one candidate is hired on their own.
        if (said.options.length < 2) said.team = null;
        if (said.team === null) said.brief = '';
        change((list) => [...list, { ...said, id: uuid(), role: 'assistant', roomId: null, briefed: false, note, createdAt: Date.now() }]);
      };

      try {
        await sendToHr({ turns: toTurns(messagesRef.current), providerId, model: model.trim() }, abort.signal, (event) => {
          reached = true;
          switch (event.type) {
            case 'delta':
              if (said.options.length > 0) said.closing += event.text;
              else said.content += event.text;
              break;
            case 'candidate':
              said.options = [...said.options, { candidate: event.candidate, avatar: freshLook(said.options), hiredId: null }];
              break;
            case 'team':
              said.team = event.name;
              said.brief = event.brief;
              break;
            case 'done':
              said.content = event.text;
              said.closing = event.closing;
              keep(event.note);
              return;
            case 'error':
              keep('stopped');
              setError(event.message);
              return;
          }
          setReply({ ...said });
        });
        keep('stopped');
      } catch (err) {
        if (abort.signal.aborted) {
          keep('stopped');
        } else if (reached) {
          keep('stopped');
          setError('The reply stopped before it finished.');
        } else {
          change((list) => list.filter((message) => message.id !== mine.id));
          setError(err instanceof ApiError ? err.message : 'Something went wrong. Try again.');
        }
      } finally {
        if (controller.current === abort) controller.current = null;
        setReply(undefined);
      }
      return reached;
    },
    [change],
  );

  const stop = useCallback(() => controller.current?.abort(), []);

  const reset = useCallback(() => {
    chatNumber.current++;
    controller.current?.abort();
    change(() => []);
    setError(null);
  }, [change]);

  const changeOption = useCallback(
    (messageId: string, index: number, part: Partial<HrOption>) => {
      change((list) =>
        list.map((message) =>
          message.id === messageId
            ? { ...message, options: message.options.map((option, at) => (at === index ? { ...option, ...part } : option)) }
            : message,
        ),
      );
    },
    [change],
  );

  const shuffleLook = useCallback(
    (messageId: string, index: number) => {
      const beside = messagesRef.current.find((message) => message.id === messageId)?.options ?? [];
      changeOption(messageId, index, { avatar: freshLook(beside) });
    },
    [changeOption],
  );

  const setLook = useCallback(
    (messageId: string, index: number, avatar: AvatarConfig) => changeOption(messageId, index, { avatar }),
    [changeOption],
  );

  /** Hire one candidate, unless they are hired already. Resolves with the teammate's id. */
  const hireOption = useCallback(
    async (messageId: string, index: number) => {
      const option = messagesRef.current.find((message) => message.id === messageId)?.options[index];
      if (!option) throw new ApiError('That candidate is no longer on offer. Ask for a new one.');
      if (option.hiredId) return option.hiredId;
      const { candidate } = option;
      const bot = await officeRef.current.hire({
        name: candidate.name,
        role: candidate.role,
        personality: candidate.personality,
        resume: candidate.resume,
        avatar: option.avatar,
        providerId: brainRef.current.providerId,
        model: brainRef.current.model.trim(),
        effort: 'low',
      });
      changeOption(messageId, index, { hiredId: bot.id });
      return bot.id;
    },
    [changeOption],
  );

  /** Put the hired members of a team in their task force, making it once there are two of them. */
  const seatTeam = useCallback(
    async (messageId: string) => {
      const message = messagesRef.current.find((entry) => entry.id === messageId);
      if (!message || message.team === null) return null;
      const memberIds = message.options.map((option) => option.hiredId).filter((id): id is string => id !== null);
      if (memberIds.length < 2) return message.roomId;
      if (message.roomId) {
        const existing = officeRef.current.rooms.find((room) => room.id === message.roomId);
        // Keep the name the user gave the task force, and anyone they added by hand.
        const everyone = [...new Set([...(existing?.memberIds ?? []), ...memberIds])];
        try {
          await officeRef.current.updateRoom(message.roomId, { name: existing?.name ?? message.team, memberIds: everyone });
          return message.roomId;
        } catch {
          // The task force was deleted since; make it again below.
        }
      }
      const room = await officeRef.current.createRoom({ name: message.team, memberIds });
      change((list) => list.map((entry) => (entry.id === messageId ? { ...entry, roomId: room.id } : entry)));
      return room.id;
    },
    [change],
  );

  /**
   * What HR should say to open the team's task force, handed out once: when
   * everyone on the team is hired and nobody has spoken there yet. HR's own
   * brief if it wrote one, otherwise one put together from the hiring chat.
   */
  const takeBrief = useCallback(
    (messageId: string, roomId: string | null) => {
      const at = messagesRef.current.findIndex((entry) => entry.id === messageId);
      const message = messagesRef.current[at];
      if (!message || !roomId || message.team === null || message.briefed) return null;
      if (message.options.some((option) => option.hiredId === null)) return null;
      // The user got there first and started the task force themselves.
      if (officeRef.current.rooms.find((room) => room.id === roomId)?.lastMessage) return null;
      change((list) => list.map((entry) => (entry.id === messageId ? { ...entry, briefed: true } : entry)));
      const asks = messagesRef.current.slice(0, at).filter((entry) => entry.role === 'user').map((entry) => entry.content);
      return message.brief || fallbackBrief(asks, message.options.map((option) => option.candidate));
    },
    [change],
  );

  /** Run a hire after the ones already under way. */
  const inTurn = useCallback(<T,>(task: () => Promise<T>): Promise<T> => {
    const run = hiring.current.then(task, task);
    hiring.current = run.catch(() => undefined);
    return run;
  }, []);

  const hire = useCallback(
    (messageId: string, index: number) =>
      inTurn(async () => {
        const botId = await hireOption(messageId, index);
        const team = (messagesRef.current.find((message) => message.id === messageId)?.team ?? null) !== null;
        const roomId = team ? await seatTeam(messageId) : null;
        return { botId, team, roomId, brief: takeBrief(messageId, roomId) };
      }),
    [inTurn, hireOption, seatTeam, takeBrief],
  );

  const hireTeam = useCallback(
    (messageId: string) =>
      inTurn(async () => {
        const count = messagesRef.current.find((message) => message.id === messageId)?.options.length ?? 0;
        for (let index = 0; index < count; index++) await hireOption(messageId, index);
        const roomId = await seatTeam(messageId);
        return roomId ? { roomId, brief: takeBrief(messageId, roomId) } : null;
      }),
    [inTurn, hireOption, seatTeam, takeBrief],
  );

  return { messages, reply, error, brain, setBrain: setSavedBrain, send, stop, reset, shuffleLook, setLook, hire, hireTeam };
}
