"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ChatPanel } from "@/components/chat/ChatPanel";
import { VoicePanel } from "@/components/chat/VoicePanel";
import { ActivityBridgeProvider } from "./ActivityBridge";
import { FaceCams } from "./FaceCams";
import { SessionHeader } from "./SessionHeader";
import { SessionToolbar } from "./SessionToolbar";
import { loadBrowserSession } from "@/lib/chat/browserSession";
import type { Transcript } from "@/lib/chat/types";
import {
  DEFAULT_CLIENT_DISPLAY,
  type VirtualClient,
} from "@/lib/chat/clientProfile";
import { PracticeSessionProvider } from "./PracticeSession";
import { ClientOpeningProvider } from "./ClientOpening";
import { RoomStateProvider } from "./RoomState";
import { PracticeTour } from "./PracticeTour";

const ACTIVITY_ROUTES = new Set([
  "/practice/feelings",
  "/practice/whiteboard",
  "/practice/chess",
]);

type SessionShellProps = {
  children: React.ReactNode;
  sessionId: string;
  name: string;
  userId: string;
  client?: VirtualClient;
  browserSession?: boolean;
  /** Students only start client-less sessions for free practice, which includes the room tour. */
  studentSession?: boolean;
};

const TOUR_SHOWN_KEY = "practice-tour-shown:";

export function SessionShell(props: SessionShellProps) {
  return props.browserSession ? (
    <BrowserSessionShell {...props} />
  ) : (
    <ActiveSessionShell {...props} />
  );
}

function BrowserSessionShell(props: SessionShellProps) {
  const router = useRouter();
  const [transcript, setTranscript] = useState<Transcript | null>(null);
  useEffect(() => {
    const saved = loadBrowserSession(props.sessionId, props.userId);
    if (!saved || saved.endedAt) {
      router.replace("/sessions/new");
      return;
    }
    setTranscript(saved);
  }, [props.sessionId, props.userId, router]);
  if (!transcript)
    return (
      <main
        className="flex min-h-dvh items-center justify-center bg-cream text-sm text-charcoal/70"
        role="status"
      >
        Opening practice session…
      </main>
    );
  return (
    <ActiveSessionShell
      {...props}
      name={transcript.name || `Practice with ${transcript.personaName}`}
      client={transcript.client}
    />
  );
}

function ActiveSessionShell({
  children,
  sessionId,
  name,
  userId,
  client: assignedClient,
  browserSession = false,
  studentSession = false,
}: SessionShellProps) {
  const client = assignedClient ?? DEFAULT_CLIENT_DISPLAY;
  const freePractice = studentSession && !assignedClient;
  const [tourOpen, setTourOpen] = useState(false);
  const pathname = usePathname();
  const activityPath = pathname.replace(`/practice/${sessionId}`, "/practice");
  const router = useRouter();
  const activityPage = ACTIVITY_ROUTES.has(activityPath);
  const [expandedChatPath, setExpandedChatPath] = useState<string | null>(browserSession ? null : pathname);
  const previousPath = useRef(pathname);
  const chatContentRef = useRef<HTMLDivElement>(null);
  const mobileChatExpanded = expandedChatPath === pathname;
  const chatTabRef = useRef<HTMLButtonElement>(null);
  const closeChatRef = useRef<HTMLButtonElement>(null);
  const [voiceMode, setVoiceMode] = useState(!browserSession);

  useEffect(() => {
    if (previousPath.current !== pathname) setExpandedChatPath(null);
    previousPath.current = pathname;
  }, [pathname]);

  useEffect(() => {
    if (!freePractice) return;
    const key = TOUR_SHOWN_KEY + sessionId;
    try {
      if (window.sessionStorage.getItem(key)) return;
      window.sessionStorage.setItem(key, "1");
    } catch {
      // Without storage the tour still opens once per page load.
    }
    setTourOpen(true);
  }, [freePractice, sessionId]);

  function closeMobileChat() {
    setExpandedChatPath(null);
    requestAnimationFrame(() => chatTabRef.current?.focus());
  }

  useEffect(() => {
    const controller = new AbortController();
    const routes = [
      "/practice",
      "/practice/whiteboard",
      "/practice/feelings",
      "/practice/chess",
      "/practice/chat",
      "/practice/settings",
    ];
    for (const path of routes) {
      const route = path.replace("/practice", `/practice/${sessionId}`);
      router.prefetch(route);
      // Automatic prefetch is disabled in Next development mode. Warm local
      // compilation too, instead of making the first click pay its cost.
      if (process.env.NODE_ENV === "development") {
        void fetch(route, { signal: controller.signal }).catch(() => {});
      }
    }
    // Route prefetch alone does not load the client-only drawing editor.
    // These imports do not mount activities or send chat messages.
    void import("@/components/activities/WhiteboardCanvas")
      .then((module) => module.preloadWhiteboardEditor())
      .catch(() => {});
    void import("@/components/activities/ChessBoard").catch(() => {});
    void import("@/components/activities/FeelingsCheckIn").catch(() => {});
    return () => controller.abort();
  }, [router, sessionId]);

  const activityPaneClassName = "session-activity-pane min-w-0 flex-1 overflow-hidden";
  const chatSidebarClassName = `session-chat-sidebar min-h-0 min-w-0 border-l border-charcoal/10 ${mobileChatExpanded ? "mobile-chat-open" : ""}`;
  const chatTabClassName = "session-chat-tab";

  function openChat() {
    setExpandedChatPath(pathname);
    requestAnimationFrame(() => {
      if (window.matchMedia("(max-width: 700px)").matches) closeChatRef.current?.focus();
      else chatContentRef.current?.focus();
    });
  }

  return (
    <PracticeSessionProvider
      session={{ sessionId, name, userId, browserSession, client }}
    >
      <ActivityBridgeProvider>
        <ClientOpeningProvider key={sessionId} sessionId={sessionId}>
          <RoomStateProvider>
            <div className="relative flex h-dvh flex-col overflow-hidden bg-cream">
              <SessionHeader />
              <div className="session-room-body relative flex min-h-0 flex-1">
                <FaceCams darkRail={activityPage} />
                <main className={activityPaneClassName}>{children}</main>
                <aside
                  className={chatSidebarClassName}
                  aria-label="Session chat"
                  data-tour="chat"
                  onKeyDown={(event) => {
                    if (mobileChatExpanded && event.key === "Escape") {
                      closeMobileChat();
                    }
                  }}
                >
                  <button
                    ref={chatTabRef}
                    type="button"
                    className={chatTabClassName}
                    aria-label="Open session chat"
                    aria-controls="session-chat-content"
                    aria-expanded={mobileChatExpanded}
                    onClick={() => {
                      setExpandedChatPath(pathname);
                      requestAnimationFrame(() => closeChatRef.current?.focus());
                    }}
                  >
                    Chat
                  </button>
                  <div id="session-chat-content" ref={chatContentRef} tabIndex={-1} className="session-chat-content outline-none">
                    <div className="session-chat-mobile-header">
                      <span>Session chat</span>
                      <button
                        ref={closeChatRef}
                        type="button"
                        onClick={closeMobileChat}
                        aria-label="Close session chat"
                      >
                        Close
                      </button>
                    </div>
                    {/* Voice requires a server-authoritative transcript (Supabase or files). */}
                    {!browserSession && (
                      <div data-tour="chat-mode" className="flex shrink-0 gap-1 border-b border-charcoal/10 bg-white px-3 pt-2">
                        <button
                          type="button"
                          onClick={() => setVoiceMode(false)}
                          aria-pressed={!voiceMode}
                          className={`rounded-t-panel px-3 py-1.5 text-xs font-semibold ${
                            voiceMode
                              ? "text-charcoal/50 hover:text-charcoal"
                              : "border-b-2 border-charcoal text-charcoal"
                          }`}
                        >
                          Text
                        </button>
                        <button
                          type="button"
                          onClick={() => setVoiceMode(true)}
                          aria-pressed={voiceMode}
                          className={`rounded-t-panel px-3 py-1.5 text-xs font-semibold ${
                            voiceMode
                              ? "border-b-2 border-charcoal text-charcoal"
                              : "text-charcoal/50 hover:text-charcoal"
                          }`}
                        >
                          Voice
                        </button>
                      </div>
                    )}
                    {/* Keep drafts mounted. Text mode stops voice capture so typed and
                        spoken turns do not compete for the same conversation. */}
                    <div className={voiceMode ? "hidden" : "contents"}>
                      <ChatPanel
                        sessionId={sessionId}
                        userId={userId}
                        browserSession={browserSession}
                        compact
                        active={!voiceMode}
                      />
                    </div>
                    {!browserSession && (
                      <div className={voiceMode ? "contents" : "hidden"}>
                        <VoicePanel
                          sessionId={sessionId}
                          personaName={client.name}
                          active={voiceMode}
                        />
                      </div>
                    )}
                  </div>
                </aside>
              </div>
              <SessionToolbar onOpenChat={openChat} onOpenTour={freePractice ? () => setTourOpen(true) : undefined} />
            </div>
            {tourOpen && <PracticeTour clientName={client.name} onClose={() => setTourOpen(false)} />}
          </RoomStateProvider>
        </ClientOpeningProvider>
      </ActivityBridgeProvider>
    </PracticeSessionProvider>
  );
}
