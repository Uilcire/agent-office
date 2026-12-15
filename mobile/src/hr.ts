// The adoption chat with Harper, the HR cat. Ported from the web app's
// src/hr.ts; here the chat is kept in the phone's database instead of the
// browser's storage.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { normalizeAvatar } from '../../shared/avatar';
import {
  DEFAULT_CLAUDE_MODEL,
  HR_CHAT_ID,
  HR_NAME,
  candidateBlock,
  type AvatarConfig,
  type Bot,
  type Candidate,
  type HrTurn,
  type Message,
  type Provider,
} from '../../shared/types';
import { randomAvatar } from './core/avatar';
import * as db from './core/db';
import { ApiError, sendToHr } from './core/engine';
import { uuid } from './core/id';

/** How HR looks. HR is built in, so this is fixed rather than stored. */
export const HR_AVATAR: AvatarConfig = { breed: 'calico', coat: '', eyes: '', collar: '#9b6fd6', extra: 'glasses' };

/** HR in the shape of a teammate, for the places that draw one (the desk, the chat list). */
export const HR_BOT: Bot = {
  id: HR_CHAT_ID,
  name: HR_NAME,
  role: 'HR cat · Adoptions',
  personality: '',
  avatar: HR_AVATAR,
  providerId: null,
  model: '',
  effort: 'medium',
  resume: null,
  createdAt: 0,
  lastMessage: null,
};

/** A message in the adoption chat. */
export interface HrMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  /** The cat HR proposed in this message, if it proposed one. */
  candidate: Candidate | null;
  /** The look the candidate will have if adopted. */
  avatar: AvatarConfig | null;
  note: Message['note'];
  createdAt: number;
}

/** The provider and model HR thinks with. A new cat starts with the same ones. */
export interface HrBrain {
  providerId: string | null;
  model: string;
}

export interface Hr {
  messages: HrMessage[];
  /** The text of the reply HR is writing right now; undefined when it is not writing. */
  reply: string | undefined;
  error: string | null;
  brain: HrBrain;
  setBrain: (brain: HrBrain) => void;
  /** Resolves false if the message never got going. */
  send: (content: string) => Promise<boolean>;
  stop: () => void;
  /** Forget the adoption chat and start a new one. */
  reset: () => void;
  /** Give the candidate in a message a new random look. */
  shuffleLook: (messageId: string) => void;
  /** Give the candidate in this message a look picked by hand. */
  setLook: (messageId: string, avatar: AvatarConfig) => void;
}

const STORE_KEY = 'hr';

interface Stored {
  messages: HrMessage[];
  brain: HrBrain | null;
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
    // HR sees the profiles it wrote earlier, in the form it wrote them.
    content: message.candidate ? `${message.content}\n\n${candidateBlock(message.candidate)}`.trim() : message.content,
  }));
}

/** The adoption chat with HR: its messages and the actions that change them. */
export function useHr(providers: Provider[], bots: Bot[]): Hr {
  const [loaded, setLoaded] = useState(false);
  const [messages, setMessages] = useState<HrMessage[]>([]);
  const [savedBrain, setSavedBrain] = useState<HrBrain | null>(null);
  const [reply, setReply] = useState<string | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const controller = useRef<AbortController | null>(null);
  /** Goes up each time the chat is started over, so a reply to the old chat is not added to the new one. */
  const chatNumber = useRef(0);
  const messagesRef = useRef(messages);
  messagesRef.current = messages;

  useEffect(() => {
    let current = true;
    db.getStored(STORE_KEY)
      .then((raw) => {
        if (!current || !raw) return;
        const stored = JSON.parse(raw) as Partial<Stored>;
        const list = Array.isArray(stored.messages) ? stored.messages : [];
        for (const message of list) if (message.avatar) message.avatar = normalizeAvatar(message.avatar, message.id);
        setMessages(list);
        setSavedBrain(stored.brain ?? null);
      })
      .catch(() => {})
      .finally(() => current && setLoaded(true));
    return () => {
      current = false;
    };
  }, []);

  useEffect(() => {
    if (!loaded) return;
    void db.setStored(STORE_KEY, JSON.stringify({ messages, brain: savedBrain } satisfies Stored)).catch(() => {});
  }, [loaded, messages, savedBrain]);

  const brain = useMemo(() => resolveBrain(savedBrain, providers, bots), [savedBrain, providers, bots]);
  const brainRef = useRef(brain);
  brainRef.current = brain;

  const send = useCallback(async (content: string) => {
    const { providerId, model } = brainRef.current;
    if (controller.current || !providerId || !model.trim()) return false;
    const abort = new AbortController();
    controller.current = abort;
    const chat = chatNumber.current;

    const mine: HrMessage = { id: uuid(), role: 'user', content, candidate: null, avatar: null, note: null, createdAt: Date.now() };
    const history = [...messagesRef.current, mine];
    setMessages(history);
    setReply('');
    setError(null);

    let reached = false;
    let text = '';
    let candidate: Candidate | null = null;
    let finished = false;

    const keep = (note: Message['note']) => {
      if (finished) return;
      finished = true;
      if ((!text && !candidate) || chat !== chatNumber.current) return;
      setMessages((list) => [
        ...list,
        { id: uuid(), role: 'assistant', content: text, candidate, avatar: candidate ? randomAvatar() : null, note, createdAt: Date.now() },
      ]);
    };

    try {
      await sendToHr({ turns: toTurns(history), providerId, model: model.trim() }, abort.signal, (event) => {
        reached = true;
        switch (event.type) {
          case 'delta':
            text += event.text;
            setReply(text);
            break;
          case 'candidate':
            candidate = event.candidate;
            break;
          case 'done':
            text = event.text;
            keep(event.note);
            break;
          case 'error':
            keep('stopped');
            finished = true;
            setError(event.message);
            break;
        }
      });
      keep('stopped');
    } catch (err) {
      if (abort.signal.aborted) {
        keep('stopped');
      } else if (reached) {
        keep('stopped');
        setError('The reply stopped before it finished.');
      } else {
        setMessages((list) => list.filter((message) => message.id !== mine.id));
        setError(err instanceof ApiError ? err.message : 'Something went wrong. Try again.');
      }
    } finally {
      if (controller.current === abort) controller.current = null;
      setReply(undefined);
    }
    return reached;
  }, []);

  const stop = useCallback(() => controller.current?.abort(), []);

  const reset = useCallback(() => {
    chatNumber.current++;
    controller.current?.abort();
    setMessages([]);
    setError(null);
  }, []);

  const shuffleLook = useCallback((messageId: string) => {
    setMessages((list) => list.map((message) => (message.id === messageId ? { ...message, avatar: randomAvatar() } : message)));
  }, []);

  const setLook = useCallback((messageId: string, avatar: AvatarConfig) => {
    setMessages((list) => list.map((message) => (message.id === messageId ? { ...message, avatar } : message)));
  }, []);

  return { messages, reply, error, brain, setBrain: setSavedBrain, send, stop, reset, shuffleLook, setLook };
}
