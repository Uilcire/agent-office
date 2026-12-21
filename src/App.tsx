import { useCallback, useEffect, useState } from "react";
import { HR_CHAT_ID, type Bot, type BotInput, type RoomInput } from "../shared/types";
import { BotForm } from "./components/BotForm";
import { ChatList } from "./components/ChatList";
import { ChatPane, type OpenChat } from "./components/ChatPane";
import { HrPane } from "./components/HrPane";
import { ChatIcon, FileIcon, GearIcon, OfficeIcon, PlusIcon } from "./components/Icons";
import { FilesView } from "./components/FilesView";
import { ConfirmDialog } from "./components/Modal";
import { OfficeView } from "./components/Office";
import { RoomForm } from "./components/RoomForm";
import { SettingsView } from "./components/SettingsView";
import { useHr } from "./hr";
import { useOffice } from "./store";
import { OpenFileContext } from "./fileLinks";

type View = "office" | "chats" | "files" | "settings";
interface Route {
  view: View;
  /** The open chat: a teammate's id or a room's id. */
  chatId: string | null;
}

// The address bar holds the current screen as a hash, e.g. #/office/<chat id>,
// so the browser's Back button and a page reload both behave as expected.
function parseRoute(hash: string): Route {
  const [view, chatId, ...rest] = hash.replace(/^#\/?/, "").split("/");
  // A file's path has slashes of its own; it is everything after #/files/.
  if (view === "files") return { view, chatId: chatId ? decodeURIComponent([chatId, ...rest].join("/")) : null };
  if (view === "chats") return { view, chatId: chatId || null };
  if (view === "settings") return { view, chatId: null };
  return { view: "office", chatId: chatId || null };
}

function useRoute(): [Route, (view: View, chatId?: string | null) => void] {
  const [route, setRoute] = useState(() => parseRoute(window.location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parseRoute(window.location.hash));
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  const navigate = useCallback((view: View, chatId?: string | null) => {
    const target = chatId && view === "files" ? chatId.split("/").map(encodeURIComponent).join("/") : chatId;
    window.location.hash = target ? `/${view}/${target}` : `/${view}`;
  }, []);
  return [route, navigate];
}

type Dialog =
  | { kind: "hire" }
  | { kind: "edit-bot"; id: string }
  | { kind: "delete-bot"; id: string }
  | { kind: "new-room" }
  | { kind: "edit-room"; id: string }
  | { kind: "delete-room"; id: string }
  | { kind: "clear"; chatId: string }
  | null;

const NAV: { view: View; label: string; icon: typeof OfficeIcon }[] = [
  { view: "office", label: "Office", icon: OfficeIcon },
  { view: "chats", label: "Chats", icon: ChatIcon },
  { view: "files", label: "Files", icon: FileIcon },
  { view: "settings", label: "Settings", icon: GearIcon },
];

export function App() {
  const office = useOffice();
  const [route, navigate] = useRoute();
  const [dialog, setDialog] = useState<Dialog>(null);

  const { view } = route;
  const { bots, rooms, setOpenChat } = office;
  const hr = useHr(office);
  // Only Office and Chats open chats; in Files the address holds a file's path.
  const chatCapable = view === "office" || view === "chats";
  const routeChatId = chatCapable ? route.chatId : null;
  const hrOpen = routeChatId === HR_CHAT_ID;

  let open: OpenChat | null = null;
  const openBot = routeChatId ? bots.find((bot) => bot.id === routeChatId) : undefined;
  const openRoom = routeChatId && !openBot ? rooms.find((room) => room.id === routeChatId) : undefined;
  if (openBot) {
    open = { kind: "dm", bot: openBot };
  } else if (openRoom) {
    const members = openRoom.memberIds.map((id) => bots.find((bot) => bot.id === id)).filter((bot): bot is Bot => bot !== undefined);
    open = { kind: "room", room: openRoom, members };
  }
  const openId = open ? routeChatId : null;

  useEffect(() => {
    setOpenChat(openId);
  }, [openId, setOpenChat]);

  // Drop a chat id from the address if that teammate or room no longer exists.
  useEffect(() => {
    if (office.status === "ready" && routeChatId && !openId && !hrOpen) navigate(view);
  }, [office.status, routeChatId, openId, hrOpen, navigate, view]);

  useEffect(() => {
    document.title = office.settings.officeName;
  }, [office.settings.officeName]);

  if (office.status !== "ready") {
    return (
      <div className="splash">
        <div className="splash-card">
          <span className="splash-logo">
            <OfficeIcon size={34} />
          </span>
          {office.status === "loading" ? (
            <p>Opening the office…</p>
          ) : (
            <>
              <p>{office.loadError}</p>
              <button type="button" className="btn btn-primary" onClick={() => void office.reload()}>
                Try again
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  const anyUnread = [...bots, ...rooms].some((chat) => office.unread[chat.id]);
  const chatView = chatCapable ? view : "chats";
  const openChat = (chatId: string) => navigate(chatView, chatId);
  const closeDialog = () => setDialog(null);
  /** Hiring starts with a chat with HR, who writes up a candidate for the user to confirm. */
  const talkToHr = () => navigate(chatView, HR_CHAT_ID);
  const openFile = (path: string) => navigate("files", path);
  const selectedId = openId ?? (hrOpen ? HR_CHAT_ID : null);

  /** Open a team's task force. With a brief, HR opens the work there and the teammate best placed to start answers. */
  const startTeam = (roomId: string, brief: string | null) => {
    hr.reset();
    navigate(chatView, roomId);
    if (brief) void office.send(roomId, brief, "hr");
  };

  /**
   * Hire one of HR's candidates. An alternative ends the hiring chat. A team
   * member stays on their card until the last of the team is hired, which
   * starts the team in its task force.
   */
  const hireCandidate = async (messageId: string, index: number) => {
    const hired = await hr.hire(messageId, index);
    if (hired.team) {
      if (hired.roomId && hired.brief) startTeam(hired.roomId, hired.brief);
      return;
    }
    hr.reset();
    navigate(chatView, hired.botId);
  };

  /** Hire the whole team HR proposed and start them in the task force made for them. */
  const hireTeam = async (messageId: string) => {
    const team = await hr.hireTeam(messageId);
    if (team) startTeam(team.roomId, team.brief);
  };

  const dialogBot = dialog && (dialog.kind === "edit-bot" || dialog.kind === "delete-bot") ? bots.find((bot) => bot.id === dialog.id) : undefined;
  const dialogRoom =
    dialog && (dialog.kind === "edit-room" || dialog.kind === "delete-room") ? rooms.find((room) => room.id === dialog.id) : undefined;
  const clearTarget = dialog?.kind === "clear" ? (bots.find((bot) => bot.id === dialog.chatId) ?? rooms.find((room) => room.id === dialog.chatId)) : undefined;

  const saveBot = async (input: BotInput) => {
    if (dialog?.kind === "edit-bot") {
      await office.updateBot(dialog.id, input);
    } else {
      const bot = await office.hire(input);
      navigate(chatCapable ? view : "office", bot.id);
    }
    closeDialog();
  };

  const saveRoom = async (input: RoomInput) => {
    if (dialog?.kind === "edit-room") {
      await office.updateRoom(dialog.id, input);
    } else {
      const room = await office.createRoom(input);
      navigate(chatView, room.id);
    }
    closeDialog();
  };

  /** Per chat id, who is talking there right now. */
  const speaking: Record<string, string | null | undefined> = {};
  for (const [chatId, turn] of Object.entries(office.streaming)) if (turn) speaking[chatId] = turn.authorId;

  const nav = (className: string) => (
    <nav className={className} aria-label="Main">
      {className === "rail" && (
        <span className="rail-brand">
          <span className="rail-logo" aria-hidden="true">
            <OfficeIcon size={20} />
          </span>
          <span className="rail-name">{office.settings.officeName}</span>
        </span>
      )}
      {NAV.map(({ view: target, label, icon: IconFor }) => {
        // While the hiring chat is open, Hire is the lit tab, not Office or Chats.
        const on = view === target && !(hrOpen && (target === "office" || target === "chats"));
        const button = (
          <button
            key={target}
            type="button"
            className={`nav-btn${on ? " is-on" : ""}${target === "settings" ? " nav-last" : ""}`}
            onClick={() => navigate(target)}
            aria-current={on ? "page" : undefined}
            title={label}
          >
            <IconFor />
            <span>{label}</span>
            {target === "chats" && anyUnread && <i className="nav-dot" aria-label="New replies" />}
          </button>
        );
        if (target !== "settings") return button;
        const hiring = hrOpen;
        return [
          <button
            key="hire"
            type="button"
            className={`nav-btn${hiring ? " is-on" : ""}`}
            onClick={talkToHr}
            aria-current={hiring ? "page" : undefined}
            title="Hire"
          >
            <PlusIcon />
            <span>Hire</span>
          </button>,
          button,
        ];
      })}
    </nav>
  );

  return (
    <OpenFileContext.Provider value={openFile}>
    <div className={`app${open || hrOpen ? " has-chat" : ""}`}>
      {nav("rail")}

      <main className={`main view-${view}`}>
        {view === "office" && (
          <OfficeView
            officeName={office.settings.officeName}
            bots={bots}
            rooms={rooms}
            typingBots={office.typingBots}
            speaking={speaking}
            unread={office.unread}
            selectedId={selectedId}
            hrBusy={hr.reply !== undefined}
            onOpenChat={openChat}
            onHire={talkToHr}
            onNewRoom={() => setDialog({ kind: "new-room" })}
            needsKey={office.providers.length === 0}
            onOpenSettings={() => navigate("settings")}
          />
        )}

        {view === "chats" && (
          <ChatList
            bots={bots}
            rooms={rooms}
            streaming={office.streaming}
            unread={office.unread}
            selectedId={selectedId}
            hrBusy={hr.reply !== undefined}
            onOpenChat={openChat}
            onHire={talkToHr}
            onNewRoom={() => setDialog({ kind: "new-room" })}
          />
        )}

        {view === "settings" && (
          <SettingsView
            settings={office.settings}
            providers={office.providers}
            bots={bots}
            onAddProvider={office.addProvider}
            onUpdateProvider={office.updateProvider}
            onRemoveProvider={office.removeProvider}
            onSaveOfficeName={office.saveOfficeName}
          />
        )}

        {view === "files" && (
          <FilesView bots={bots} openPath={route.chatId} onOpen={(path) => navigate("files", path)} />
        )}

        {chatCapable && open && openId && (
          <ChatPane
            chat={open}
            bots={bots}
            providers={office.providers}
            entries={office.messages[openId]}
            turn={office.streaming[openId]}
            error={office.chatErrors[openId]}
            docked={view === "office"}
            onSend={(content) => office.send(openId, content)}
            onStop={() => office.stop(openId)}
            onClose={() => navigate(view)}
            onEdit={() => setDialog(open.kind === "dm" ? { kind: "edit-bot", id: openId } : { kind: "edit-room", id: openId })}
            onClear={() => setDialog({ kind: "clear", chatId: openId })}
            onOpenSettings={() => navigate("settings")}
          />
        )}

        {chatCapable && hrOpen && (
          <HrPane
            hr={hr}
            providers={office.providers}
            docked={view === "office"}
            onHire={hireCandidate}
            onHireTeam={hireTeam}
            onOpenChat={openChat}
            onUseForm={() => setDialog({ kind: "hire" })}
            onClose={() => navigate(view)}
            onOpenSettings={() => navigate("settings")}
          />
        )}

        {view === "chats" && !open && !hrOpen && (
          <div className="chat-placeholder">
            <ChatIcon size={40} />
            <p>Pick a teammate or a task force to start chatting.</p>
          </div>
        )}
      </main>

      {nav("tabbar")}

      {(dialog?.kind === "hire" || (dialog?.kind === "edit-bot" && dialogBot)) && (
        <BotForm
          bot={dialogBot ?? null}
          providers={office.providers}
          onSave={saveBot}
          onDelete={dialogBot ? () => setDialog({ kind: "delete-bot", id: dialogBot.id }) : undefined}
          onClose={closeDialog}
          onOpenSettings={() => {
            closeDialog();
            navigate("settings");
          }}
        />
      )}

      {dialog?.kind === "delete-bot" && dialogBot && (
        <ConfirmDialog
          title={`Let ${dialogBot.name} go?`}
          message={`${dialogBot.name} and your one-to-one conversation with them will be deleted, and they will leave every task force. This cannot be undone.`}
          confirmLabel="Let go"
          onCancel={() => setDialog({ kind: "edit-bot", id: dialogBot.id })}
          onConfirm={() => {
            closeDialog();
            void office.removeBot(dialogBot.id);
          }}
        />
      )}

      {(dialog?.kind === "new-room" || (dialog?.kind === "edit-room" && dialogRoom)) && (
        <RoomForm
          room={dialogRoom ?? null}
          bots={bots}
          onSave={saveRoom}
          onDelete={dialogRoom ? () => setDialog({ kind: "delete-room", id: dialogRoom.id }) : undefined}
          onClose={closeDialog}
        />
      )}

      {dialog?.kind === "delete-room" && dialogRoom && (
        <ConfirmDialog
          title={`Delete ${dialogRoom.name}?`}
          message="The task force and every message in it will be deleted. The teammates stay in the office. This cannot be undone."
          confirmLabel="Delete task force"
          onCancel={() => setDialog({ kind: "edit-room", id: dialogRoom.id })}
          onConfirm={() => {
            closeDialog();
            void office.removeRoom(dialogRoom.id);
          }}
        />
      )}

      {dialog?.kind === "clear" && clearTarget && (
        <ConfirmDialog
          title="Clear this chat?"
          message={
            "memberIds" in clearTarget
              ? `Every message in ${clearTarget.name} will be deleted. The task force itself stays. This cannot be undone.`
              : `Every message with ${clearTarget.name} will be deleted. ${clearTarget.name} stays in the office. This cannot be undone.`
          }
          confirmLabel="Clear chat"
          onCancel={closeDialog}
          onConfirm={() => {
            closeDialog();
            void office.clearChat(clearTarget.id);
          }}
        />
      )}
    </div>
    </OpenFileContext.Provider>
  );
}
