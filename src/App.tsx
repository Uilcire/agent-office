import { useCallback, useEffect, useState } from "react";
import type { BotInput } from "../shared/types";
import { BotForm } from "./components/BotForm";
import { ChatList } from "./components/ChatList";
import { ChatPane } from "./components/ChatPane";
import { ChatIcon, GearIcon, OfficeIcon } from "./components/Icons";
import { ConfirmDialog } from "./components/Modal";
import { OfficeView } from "./components/Office";
import { SettingsView } from "./components/SettingsView";
import { useOffice } from "./store";

type View = "office" | "chats" | "settings";
interface Route {
  view: View;
  botId: string | null;
}

// The address bar holds the current screen as a hash, e.g. #/office/<bot id>,
// so the browser's Back button and a page reload both behave as expected.
function parseRoute(hash: string): Route {
  const [view, botId] = hash.replace(/^#\/?/, "").split("/");
  if (view === "chats") return { view, botId: botId || null };
  if (view === "settings") return { view, botId: null };
  return { view: "office", botId: botId || null };
}

function useRoute(): [Route, (view: View, botId?: string | null) => void] {
  const [route, setRoute] = useState(() => parseRoute(window.location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parseRoute(window.location.hash));
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  const navigate = useCallback((view: View, botId?: string | null) => {
    window.location.hash = botId ? `/${view}/${botId}` : `/${view}`;
  }, []);
  return [route, navigate];
}

type Dialog =
  | { kind: "hire" }
  | { kind: "edit"; botId: string }
  | { kind: "confirm-delete"; botId: string }
  | { kind: "confirm-clear"; botId: string }
  | null;

const NAV: { view: View; label: string; icon: typeof OfficeIcon }[] = [
  { view: "office", label: "Office", icon: OfficeIcon },
  { view: "chats", label: "Chats", icon: ChatIcon },
  { view: "settings", label: "Settings", icon: GearIcon },
];

export function App() {
  const office = useOffice();
  const [route, navigate] = useRoute();
  const [dialog, setDialog] = useState<Dialog>(null);

  const { view } = route;
  const selectedBot = route.botId ? (office.bots.find((bot) => bot.id === route.botId) ?? null) : null;
  const selectedId = selectedBot?.id ?? null;
  const { setOpenBot } = office;

  useEffect(() => {
    setOpenBot(selectedId);
  }, [selectedId, setOpenBot]);

  // Drop a bot id from the address if that teammate no longer exists.
  useEffect(() => {
    if (office.status === "ready" && route.botId && !selectedBot) navigate(view);
  }, [office.status, route.botId, selectedBot, navigate, view]);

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

  const anyUnread = office.bots.some((bot) => office.unread[bot.id]);
  const openBot = (botId: string) => navigate(view === "settings" ? "chats" : view, botId);
  const dialogBot = dialog && "botId" in dialog ? (office.bots.find((bot) => bot.id === dialog.botId) ?? null) : null;

  const saveBot = async (input: BotInput) => {
    if (dialog?.kind === "edit") {
      await office.updateBot(dialog.botId, input);
    } else {
      const bot = await office.hire(input);
      navigate(view === "settings" ? "office" : view, bot.id);
    }
    setDialog(null);
  };

  const nav = (className: string) => (
    <nav className={className} aria-label="Main">
      {className === "rail" && (
        <span className="rail-logo" aria-hidden="true">
          AO
        </span>
      )}
      {NAV.map(({ view: target, label, icon: IconFor }) => (
        <button
          key={target}
          type="button"
          className={`nav-btn${view === target ? " is-on" : ""}${target === "settings" ? " nav-last" : ""}`}
          onClick={() => navigate(target)}
          aria-current={view === target ? "page" : undefined}
          title={label}
        >
          <IconFor />
          <span>{label}</span>
          {target === "chats" && anyUnread && <i className="nav-dot" aria-label="New replies" />}
        </button>
      ))}
    </nav>
  );

  return (
    <div className={`app${selectedBot ? " has-chat" : ""}`}>
      {nav("rail")}

      <main className={`main view-${view}`}>
        {view === "office" && (
          <OfficeView
            officeName={office.settings.officeName}
            bots={office.bots}
            streaming={office.streaming}
            unread={office.unread}
            selectedBotId={selectedId}
            onOpenBot={openBot}
            onHire={() => setDialog({ kind: "hire" })}
          />
        )}

        {view === "chats" && (
          <ChatList
            bots={office.bots}
            streaming={office.streaming}
            unread={office.unread}
            selectedBotId={selectedId}
            onOpenBot={openBot}
            onHire={() => setDialog({ kind: "hire" })}
          />
        )}

        {view === "settings" && (
          <SettingsView
            settings={office.settings}
            onSaveApiKey={office.saveApiKey}
            onRemoveApiKey={office.removeApiKey}
            onSaveOfficeName={office.saveOfficeName}
          />
        )}

        {view !== "settings" && selectedBot && (
          <ChatPane
            bot={selectedBot}
            messages={office.messages[selectedBot.id]}
            streamingText={office.streaming[selectedBot.id]}
            error={office.chatErrors[selectedBot.id]}
            hasKey={office.settings.hasKey}
            docked={view === "office"}
            onSend={(content) => office.send(selectedBot.id, content)}
            onStop={() => office.stop(selectedBot.id)}
            onClose={() => navigate(view)}
            onEdit={() => setDialog({ kind: "edit", botId: selectedBot.id })}
            onClear={() => setDialog({ kind: "confirm-clear", botId: selectedBot.id })}
            onOpenSettings={() => navigate("settings")}
          />
        )}

        {view === "chats" && !selectedBot && (
          <div className="chat-placeholder">
            <ChatIcon size={40} />
            <p>Pick a teammate to start chatting.</p>
          </div>
        )}
      </main>

      {nav("tabbar")}

      {dialog?.kind === "hire" && <BotForm bot={null} onSave={saveBot} onClose={() => setDialog(null)} />}

      {dialog?.kind === "edit" && dialogBot && (
        <BotForm
          bot={dialogBot}
          onSave={saveBot}
          onDelete={() => setDialog({ kind: "confirm-delete", botId: dialogBot.id })}
          onClose={() => setDialog(null)}
        />
      )}

      {dialog?.kind === "confirm-delete" && dialogBot && (
        <ConfirmDialog
          title={`Let ${dialogBot.name} go?`}
          message={`${dialogBot.name} and the whole conversation with them will be deleted. This cannot be undone.`}
          confirmLabel="Let go"
          onCancel={() => setDialog({ kind: "edit", botId: dialogBot.id })}
          onConfirm={() => {
            setDialog(null);
            void office.removeBot(dialogBot.id);
          }}
        />
      )}

      {dialog?.kind === "confirm-clear" && dialogBot && (
        <ConfirmDialog
          title="Clear this chat?"
          message={`Every message with ${dialogBot.name} will be deleted. ${dialogBot.name} stays in the office. This cannot be undone.`}
          confirmLabel="Clear chat"
          onCancel={() => setDialog(null)}
          onConfirm={() => {
            setDialog(null);
            void office.clearChat(dialogBot.id);
          }}
        />
      )}
    </div>
  );
}
