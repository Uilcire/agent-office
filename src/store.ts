import { useCallback, useEffect, useRef, useState } from "react";
import type { Bot, BotInput, Message, Settings } from "../shared/types";
import { ApiError, api, sendMessage } from "./api";

function errorText(err: unknown): string {
  return err instanceof ApiError ? err.message : "Something went wrong. Try again.";
}

function preview(message: Message): Bot["lastMessage"] {
  return { content: message.content.slice(0, 160), sender: message.sender, createdAt: message.createdAt };
}

export interface Office {
  status: "loading" | "ready" | "error";
  loadError: string | null;
  settings: Settings;
  bots: Bot[];
  /** Messages per bot id; undefined until that chat has been loaded. */
  messages: Record<string, Message[] | undefined>;
  /** Text of the reply being written right now, per bot id. */
  streaming: Record<string, string | undefined>;
  chatErrors: Record<string, string | undefined>;
  /** Bots with a finished reply the user has not opened yet. */
  unread: Record<string, boolean | undefined>;
  reload: () => Promise<void>;
  setOpenBot: (botId: string | null) => void;
  hire: (input: BotInput) => Promise<Bot>;
  updateBot: (id: string, input: BotInput) => Promise<void>;
  removeBot: (id: string) => Promise<void>;
  /** Resolves false if the message never reached the server. */
  send: (botId: string, content: string) => Promise<boolean>;
  stop: (botId: string) => void;
  clearChat: (botId: string) => Promise<void>;
  saveApiKey: (apiKey: string) => Promise<void>;
  removeApiKey: () => Promise<void>;
  saveOfficeName: (name: string) => Promise<void>;
}

const EMPTY_SETTINGS: Settings = { officeName: "Agent Office", hasKey: false, keyHint: null };

/** All of the app's data and the actions that change it. */
export function useOffice(): Office {
  const [status, setStatus] = useState<Office["status"]>("loading");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [settings, setSettings] = useState<Settings>(EMPTY_SETTINGS);
  const [bots, setBots] = useState<Bot[]>([]);
  const [messages, setMessages] = useState<Office["messages"]>({});
  const [streaming, setStreaming] = useState<Office["streaming"]>({});
  const [chatErrors, setChatErrors] = useState<Office["chatErrors"]>({});
  const [unread, setUnread] = useState<Office["unread"]>({});

  const controllers = useRef<Record<string, AbortController | undefined>>({});
  const openBot = useRef<string | null>(null);
  const loaded = useRef<Record<string, boolean>>({});

  const reload = useCallback(async () => {
    try {
      const state = await api.state();
      setSettings(state.settings);
      setBots(state.bots);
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

  const loadMessages = useCallback(async (botId: string) => {
    if (loaded.current[botId]) return;
    loaded.current[botId] = true;
    try {
      const list = await api.messages(botId);
      // Keep anything that arrived locally while the history was loading.
      setMessages((all) => {
        const local = (all[botId] ?? []).filter((m) => !list.some((saved) => saved.id === m.id));
        return { ...all, [botId]: [...list, ...local] };
      });
    } catch (err) {
      loaded.current[botId] = false;
      setChatErrors((all) => ({ ...all, [botId]: errorText(err) }));
    }
  }, []);

  const setOpenBot = useCallback(
    (botId: string | null) => {
      openBot.current = botId;
      if (botId) {
        setUnread((all) => (all[botId] ? { ...all, [botId]: false } : all));
        void loadMessages(botId);
      }
    },
    [loadMessages],
  );

  const touchBot = useCallback((botId: string, message: Message) => {
    setBots((list) => list.map((bot) => (bot.id === botId ? { ...bot, lastMessage: preview(message) } : bot)));
  }, []);

  const appendMessage = useCallback((botId: string, message: Message) => {
    setMessages((all) => ({ ...all, [botId]: [...(all[botId] ?? []), message] }));
  }, []);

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
  }, []);

  const send = useCallback(
    async (botId: string, content: string) => {
      if (controllers.current[botId]) return false;
      const controller = new AbortController();
      controllers.current[botId] = controller;

      const pending: Message = {
        id: `pending-${Date.now()}`,
        botId,
        sender: "user",
        content,
        note: null,
        createdAt: Date.now(),
      };
      appendMessage(botId, pending);
      setStreaming((all) => ({ ...all, [botId]: "" }));
      setChatErrors((all) => ({ ...all, [botId]: undefined }));

      let reached = false;
      let finished = false;
      let botMessageId: string | null = null;
      let text = "";

      const keepPartial = () => {
        if (!text) return;
        const partial: Message = {
          id: botMessageId ?? `partial-${Date.now()}`,
          botId,
          sender: "bot",
          content: text,
          note: "stopped",
          createdAt: Date.now(),
        };
        appendMessage(botId, partial);
        touchBot(botId, partial);
      };

      try {
        await sendMessage(botId, content, controller.signal, (event) => {
          if (event.type === "start") {
            reached = true;
            botMessageId = event.botMessageId;
            setMessages((all) => ({
              ...all,
              [botId]: (all[botId] ?? []).map((m) => (m.id === pending.id ? event.userMessage : m)),
            }));
            touchBot(botId, event.userMessage);
          } else if (event.type === "delta") {
            text += event.text;
            const soFar = text;
            setStreaming((all) => ({ ...all, [botId]: soFar }));
          } else if (event.type === "done") {
            finished = true;
            appendMessage(botId, event.message);
            touchBot(botId, event.message);
            if (openBot.current !== botId) setUnread((all) => ({ ...all, [botId]: true }));
          } else {
            finished = true;
            keepPartial();
            setChatErrors((all) => ({ ...all, [botId]: event.message }));
          }
        });
        if (!finished) keepPartial();
      } catch (err) {
        if (controller.signal.aborted) {
          keepPartial();
        } else if (reached) {
          keepPartial();
          setChatErrors((all) => ({ ...all, [botId]: "The connection dropped before the reply finished." }));
        } else {
          setMessages((all) => ({ ...all, [botId]: (all[botId] ?? []).filter((m) => m.id !== pending.id) }));
          setChatErrors((all) => ({ ...all, [botId]: errorText(err) }));
        }
      } finally {
        controllers.current[botId] = undefined;
        setStreaming((all) => ({ ...all, [botId]: undefined }));
      }
      return reached;
    },
    [appendMessage, touchBot],
  );

  const stop = useCallback((botId: string) => {
    controllers.current[botId]?.abort();
  }, []);

  const clearChat = useCallback(async (botId: string) => {
    controllers.current[botId]?.abort();
    await api.clearMessages(botId);
    setMessages((all) => ({ ...all, [botId]: [] }));
    setChatErrors((all) => ({ ...all, [botId]: undefined }));
    setBots((list) => list.map((bot) => (bot.id === botId ? { ...bot, lastMessage: null } : bot)));
  }, []);

  const saveApiKey = useCallback(async (apiKey: string) => {
    setSettings(await api.saveApiKey(apiKey));
  }, []);

  const removeApiKey = useCallback(async () => {
    setSettings(await api.deleteApiKey());
  }, []);

  const saveOfficeName = useCallback(async (name: string) => {
    setSettings(await api.saveOfficeName(name));
  }, []);

  return {
    status,
    loadError,
    settings,
    bots,
    messages,
    streaming,
    chatErrors,
    unread,
    reload,
    setOpenBot,
    hire,
    updateBot,
    removeBot,
    send,
    stop,
    clearChat,
    saveApiKey,
    removeApiKey,
    saveOfficeName,
  };
}
