// Adapted from the web app's src/store.ts: the same state and actions, backed by
// the on-device engine instead of the office server.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  HR_CHAT_ID,
  type Bot,
  type BotInput,
  type Message,
  type MessagePreview,
  type Provider,
  type ProviderInput,
  type Room,
  type RoomInput,
  type Settings,
} from "../../shared/types";
import { ApiError, api, sendMessage, steer } from "./core/engine";

function errorText(err: unknown): string {
  return err instanceof ApiError ? err.message : "Something went wrong. Try again.";
}

function preview(message: Message): MessagePreview {
  return {
    content: message.content.slice(0, 160),
    sender: message.sender,
    authorId: message.authorId,
    createdAt: message.createdAt,
  };
}

/** A line in a chat that is not a message, such as "Nobody had anything to add". Not saved. */
export interface Notice {
  id: string;
  notice: string;
  tone: "info" | "error";
}

export type ChatEntry = Message | Notice;

export function isNotice(entry: ChatEntry): entry is Notice {
  return "notice" in entry;
}

/** The reply being written right now in one chat. */
export interface Turn {
  /** Who is writing; null in the short gaps between speakers in a room. */
  authorId: string | null;
  text: string;
  /** What the author is doing with a tool right now, such as "Searching the web for …". */
  activity?: string;
}

export interface Office {
  status: "loading" | "ready" | "error";
  loadError: string | null;
  settings: Settings;
  providers: Provider[];
  bots: Bot[];
  rooms: Room[];
  /** Entries per chat id (a bot's id or a room's id); undefined until that chat has been loaded. */
  messages: Record<string, ChatEntry[] | undefined>;
  /** Per chat id: set while replies are coming in. */
  streaming: Record<string, Turn | undefined>;
  chatErrors: Record<string, string | undefined>;
  /** Chats with a finished reply the user has not opened yet. */
  unread: Record<string, boolean | undefined>;
  /** Bots that are working right now, in any chat, with what they are doing ("" when just writing). */
  typingBots: Map<string, string>;
  reload: () => Promise<void>;
  setOpenChat: (chatId: string | null) => void;
  hire: (input: BotInput) => Promise<Bot>;
  updateBot: (id: string, input: BotInput) => Promise<void>;
  removeBot: (id: string) => Promise<void>;
  createRoom: (input: RoomInput) => Promise<Room>;
  updateRoom: (id: string, input: RoomInput) => Promise<void>;
  removeRoom: (id: string) => Promise<void>;
  /**
   * Send a message, or with `content` null ask a room to keep talking.
   * Resolves false if the request never reached the server.
   */
  send: (chatId: string, content: string | null, from?: "user" | "hr") => Promise<boolean>;
  stop: (chatId: string) => void;
  clearChat: (chatId: string) => Promise<void>;
  addProvider: (input: ProviderInput) => Promise<Provider>;
  updateProvider: (id: string, input: ProviderInput) => Promise<void>;
  removeProvider: (id: string) => Promise<void>;
  saveOfficeName: (name: string) => Promise<void>;
}

const EMPTY_SETTINGS: Settings = { officeName: "Agent Office" };
const BETWEEN_TURNS: Turn = { authorId: null, text: "" };

/** All of the app's data and the actions that change it. */
export function useOffice(): Office {
  const [status, setStatus] = useState<Office["status"]>("loading");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [settings, setSettings] = useState<Settings>(EMPTY_SETTINGS);
  const [providers, setProviders] = useState<Provider[]>([]);
  const [bots, setBots] = useState<Bot[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [messages, setMessages] = useState<Office["messages"]>({});
  const [streaming, setStreaming] = useState<Office["streaming"]>({});
  const [chatErrors, setChatErrors] = useState<Office["chatErrors"]>({});
  const [unread, setUnread] = useState<Office["unread"]>({});

  const controllers = useRef<Record<string, AbortController | undefined>>({});
  const openChat = useRef<string | null>(null);
  const loaded = useRef<Record<string, boolean>>({});
  // The latest lists, for callbacks that outlive a render.
  const botsRef = useRef(bots);
  botsRef.current = bots;
  const roomsRef = useRef(rooms);
  roomsRef.current = rooms;

  const reload = useCallback(async () => {
    try {
      const state = await api.state();
      setSettings(state.settings);
      setProviders(state.providers);
      setBots(state.bots);
      setRooms(state.rooms);
      setStatus("ready");
      setLoadError(null);
    } catch (err) {
      setLoadError(errorText(err));
      setStatus((current) => (current === "ready" ? "ready" : "error"));
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const loadMessages = useCallback(async (chatId: string) => {
    if (loaded.current[chatId]) return;
    loaded.current[chatId] = true;
    try {
      const list = await api.messages(chatId);
      // Keep anything that arrived locally while the history was loading.
      setMessages((all) => {
        const local = (all[chatId] ?? []).filter((entry) => !list.some((saved) => saved.id === entry.id));
        return { ...all, [chatId]: [...list, ...local] };
      });
    } catch (err) {
      loaded.current[chatId] = false;
      setChatErrors((all) => ({ ...all, [chatId]: errorText(err) }));
    }
  }, []);

  const setOpenChat = useCallback(
    (chatId: string | null) => {
      openChat.current = chatId;
      if (chatId) {
        setUnread((all) => (all[chatId] ? { ...all, [chatId]: false } : all));
        void loadMessages(chatId);
      }
    },
    [loadMessages],
  );

  /** Show a message as the latest one in its chat's preview. */
  const touch = useCallback((chatId: string, message: Message | null) => {
    const lastMessage = message ? preview(message) : null;
    setBots((list) => list.map((bot) => (bot.id === chatId ? { ...bot, lastMessage } : bot)));
    setRooms((list) => list.map((room) => (room.id === chatId ? { ...room, lastMessage } : room)));
  }, []);

  const append = useCallback((chatId: string, entry: ChatEntry) => {
    setMessages((all) => ({ ...all, [chatId]: [...(all[chatId] ?? []), entry] }));
  }, []);

  // ---------- teammates ----------

  const hire = useCallback(async (input: BotInput) => {
    const bot = await api.createBot(input);
    loaded.current[bot.id] = true;
    setMessages((all) => ({ ...all, [bot.id]: [] }));
    setBots((list) => [...list, bot]);
    return bot;
  }, []);

  const updateBot = useCallback(async (id: string, input: BotInput) => {
    const saved = await api.updateBot(id, input);
    setBots((list) => list.map((bot) => (bot.id === id ? { ...saved, lastMessage: bot.lastMessage } : bot)));
  }, []);

  const removeBot = useCallback(async (id: string) => {
    controllers.current[id]?.abort();
    await api.deleteBot(id);
    setBots((list) => list.filter((bot) => bot.id !== id));
    setRooms((list) => list.map((room) => ({ ...room, memberIds: room.memberIds.filter((member) => member !== id) })));
  }, []);

  // ---------- rooms ----------

  const createRoom = useCallback(async (input: RoomInput) => {
    const room = await api.createRoom(input);
    loaded.current[room.id] = true;
    setMessages((all) => ({ ...all, [room.id]: [] }));
    // Known at once, so a message sent to the new task force right away is treated as a room's.
    roomsRef.current = [...roomsRef.current, room];
    setRooms((list) => [...list, room]);
    return room;
  }, []);

  const updateRoom = useCallback(async (id: string, input: RoomInput) => {
    const saved = await api.updateRoom(id, input);
    setRooms((list) => list.map((room) => (room.id === id ? { ...saved, lastMessage: room.lastMessage } : room)));
  }, []);

  const removeRoom = useCallback(async (id: string) => {
    controllers.current[id]?.abort();
    await api.deleteRoom(id);
    setRooms((list) => list.filter((room) => room.id !== id));
  }, []);

  // ---------- chatting ----------

  const send = useCallback(
    async (chatId: string, content: string | null, from: "user" | "hr" = "user") => {
      if (controllers.current[chatId]) {
        // Teammates are mid-task: the message steers them instead of starting a new round.
        if (content === null || from === "hr") return false;
        const pending: Message = {
          id: `pending-${Date.now()}`,
          chatId,
          sender: "user",
          authorId: null,
          content,
          note: null,
          createdAt: Date.now(),
        };
        append(chatId, pending);
        try {
          const saved = await steer(chatId, content);
          setMessages((all) => ({
            ...all,
            [chatId]: (all[chatId] ?? []).map((entry) => (entry.id === pending.id ? saved : entry)),
          }));
          touch(chatId, saved);
          return true;
        } catch (err) {
          setMessages((all) => ({ ...all, [chatId]: (all[chatId] ?? []).filter((entry) => entry.id !== pending.id) }));
          setChatErrors((all) => ({ ...all, [chatId]: errorText(err) }));
          return false;
        }
      }
      const controller = new AbortController();
      controllers.current[chatId] = controller;

      const inRoom = roomsRef.current.some((room) => room.id === chatId);
      const nameOf = (botId: string) => botsRef.current.find((bot) => bot.id === botId)?.name ?? "A teammate";
      const setTurn = (turn: Turn) => setStreaming((all) => ({ ...all, [chatId]: turn }));

      const pending: Message | null =
        content === null
          ? null
          : {
              id: `pending-${Date.now()}`,
              chatId,
              // HR's brief to a new team is shown as HR's, not as the user's own message.
              sender: from === "hr" ? "bot" : "user",
              authorId: from === "hr" ? HR_CHAT_ID : null,
              content,
              note: null,
              createdAt: Date.now(),
            };
      if (pending) append(chatId, pending);
      setTurn(BETWEEN_TURNS);
      setChatErrors((all) => ({ ...all, [chatId]: undefined }));

      let reached = false;
      // Whether anyone in a room said something (or failed to), so a round where everyone passed is not silent.
      let heard = false;
      // The reply that is being written right now, if any.
      let turn: { authorId: string; messageId: string; text: string } | null = null;

      /** Keep whatever text an unfinished reply had produced. */
      const keepPartial = () => {
        if (turn && turn.text) {
          const partial: Message = {
            id: turn.messageId,
            chatId,
            sender: "bot",
            authorId: turn.authorId,
            content: turn.text,
            note: "stopped",
            createdAt: Date.now(),
          };
          append(chatId, partial);
          touch(chatId, partial);
        }
        turn = null;
      };

      try {
        await sendMessage(chatId, content, controller.signal, (event) => {
          switch (event.type) {
            case "start": {
              reached = true;
              const saved = event.userMessage;
              if (pending && saved) {
                setMessages((all) => ({
                  ...all,
                  [chatId]: (all[chatId] ?? []).map((entry) => (entry.id === pending.id ? saved : entry)),
                }));
                touch(chatId, saved);
              }
              break;
            }
            case "turn":
              turn = { authorId: event.authorId, messageId: event.messageId, text: "" };
              setTurn({ authorId: event.authorId, text: "" });
              break;
            case "delta":
              if (turn) {
                turn.text += event.text;
                setTurn({ authorId: turn.authorId, text: turn.text });
              }
              break;
            case "activity":
              if (turn) setTurn({ authorId: turn.authorId, text: turn.text, activity: event.label || undefined });
              break;
            case "message":
              turn = null;
              heard = true;
              append(chatId, event.message);
              touch(chatId, event.message);
              setTurn(BETWEEN_TURNS);
              if (openChat.current !== chatId) setUnread((all) => ({ ...all, [chatId]: true }));
              break;
            case "pass":
              // A teammate with nothing to add stays quiet; nothing is shown.
              turn = null;
              setTurn(BETWEEN_TURNS);
              break;
            case "turn-error":
              turn = null;
              heard = true;
              if (inRoom) {
                append(chatId, {
                  id: `notice-${event.authorId}-${Date.now()}`,
                  notice: `${nameOf(event.authorId)} could not reply. ${event.message}`,
                  tone: "error",
                });
              } else {
                setChatErrors((all) => ({ ...all, [chatId]: event.message }));
              }
              setTurn(BETWEEN_TURNS);
              break;
            case "error":
              keepPartial();
              setChatErrors((all) => ({ ...all, [chatId]: event.message }));
              break;
            case "done":
              if (inRoom && !heard) {
                append(chatId, { id: `notice-quiet-${Date.now()}`, notice: "Nobody had anything to add.", tone: "info" });
              }
              break;
          }
        }, from);
        keepPartial();
      } catch (err) {
        if (controller.signal.aborted) {
          keepPartial();
        } else if (reached) {
          keepPartial();
          setChatErrors((all) => ({ ...all, [chatId]: "The connection dropped before the reply finished." }));
        } else {
          if (pending) {
            setMessages((all) => ({
              ...all,
              [chatId]: (all[chatId] ?? []).filter((entry) => entry.id !== pending.id),
            }));
          }
          setChatErrors((all) => ({ ...all, [chatId]: errorText(err) }));
        }
      } finally {
        controllers.current[chatId] = undefined;
        setStreaming((all) => ({ ...all, [chatId]: undefined }));
      }
      return reached;
    },
    [append, touch],
  );

  const stop = useCallback((chatId: string) => {
    controllers.current[chatId]?.abort();
  }, []);

  const clearChat = useCallback(
    async (chatId: string) => {
      controllers.current[chatId]?.abort();
      await api.clearMessages(chatId);
      setMessages((all) => ({ ...all, [chatId]: [] }));
      setChatErrors((all) => ({ ...all, [chatId]: undefined }));
      touch(chatId, null);
    },
    [touch],
  );

  // ---------- providers & settings ----------

  const addProvider = useCallback(async (input: ProviderInput) => {
    const provider = await api.createProvider(input);
    setProviders((list) => [...list, provider]);
    return provider;
  }, []);

  const updateProvider = useCallback(async (id: string, input: ProviderInput) => {
    const saved = await api.updateProvider(id, input);
    setProviders((list) => list.map((provider) => (provider.id === id ? saved : provider)));
  }, []);

  const removeProvider = useCallback(async (id: string) => {
    await api.deleteProvider(id);
    setProviders((list) => list.filter((provider) => provider.id !== id));
    // Teammates that used it fall back to demo mode, as on the server.
    setBots((list) => list.map((bot) => (bot.providerId === id ? { ...bot, providerId: null } : bot)));
  }, []);

  const saveOfficeName = useCallback(async (name: string) => {
    setSettings(await api.saveOfficeName(name));
  }, []);

  const typingBots = useMemo(() => {
    const ids = new Map<string, string>();
    for (const turn of Object.values(streaming)) if (turn?.authorId) ids.set(turn.authorId, turn.activity ?? "");
    return ids;
  }, [streaming]);

  return {
    status,
    loadError,
    settings,
    providers,
    bots,
    rooms,
    messages,
    streaming,
    chatErrors,
    unread,
    typingBots,
    reload,
    setOpenChat,
    hire,
    updateBot,
    removeBot,
    createRoom,
    updateRoom,
    removeRoom,
    send,
    stop,
    clearChat,
    addProvider,
    updateProvider,
    removeProvider,
    saveOfficeName,
  };
}
