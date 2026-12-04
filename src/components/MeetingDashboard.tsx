"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  Bot,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  FolderKanban,
  Home,
  ListChecks,
  Menu,
  Mic,
  Play,
  RotateCcw,
  Search,
  Send,
  Share2,
  Sparkles,
  Star,
  Timer,
  Wand2,
  X,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { MeetingActionItem, MeetingStatus } from "@/db/schema";
import { formatDurationSeconds } from "@/lib/format";

export interface MeetingListItem {
  id: string;
  title: string;
  createdAt: string;
  durationS: number;
  status: MeetingStatus;
  summary: string | null;
  decisions: string[];
  actions: MeetingActionItem[];
  shareToken: string | null;
}

type FilterView = "all" | "recent" | "ready" | "actions" | "shared" | "error";

type AssistantMode =
  | { kind: "idle" }
  | { kind: "summaries" }
  | { kind: "decisions" }
  | { kind: "actions" }
  | { kind: "shared_and_retry" }
  | { kind: "search"; query: string };

function subscribeNoop(): () => void {
  return () => {};
}

function getClientGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function getServerGreeting(): string {
  return "Welcome back";
}

function formatRelativeTime(isoDate: string, nowMs: number): string {
  const diffMs = Math.max(0, nowMs - new Date(isoDate).getTime());
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(isoDate).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

function formatTotalDuration(totalSeconds: number): {
  primary: string;
  secondary?: string;
} {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return {
      primary: `${hrs}h`,
      secondary: `${mins}m`,
    };
  }
  if (mins > 0) {
    return {
      primary: `${mins}m`,
      secondary: `${secs}s`,
    };
  }
  return { primary: `${secs}s` };
}

const FILTER_LABELS: Record<FilterView, string> = {
  all: "Recent Meetings",
  recent: "This Week",
  ready: "Ready Notes",
  actions: "Meetings with Actions",
  shared: "Shared Meetings",
  error: "Needs Retry",
};

export function MeetingDashboard() {
  const [meetingsList, setMeetingsList] = useState<MeetingListItem[]>([]);
  const [referenceNowMs, setReferenceNowMs] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeFilter, setActiveFilter] = useState<FilterView>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [showAllMeetings, setShowAllMeetings] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [mobileAssistantOpen, setMobileAssistantOpen] = useState(false);

  const [assistantScopeId, setAssistantScopeId] = useState<string>("all");
  const [assistantInput, setAssistantInput] = useState("");
  const [assistantMode, setAssistantMode] = useState<AssistantMode>({
    kind: "idle",
  });

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const greeting = useSyncExternalStore(
    subscribeNoop,
    getClientGreeting,
    getServerGreeting,
  );

  const fetchMeetings = useCallback(async () => {
    const res = await fetch("/api/meetings", { cache: "no-store" });
    const data = (await res.json().catch(() => ({}))) as {
      meetings?: MeetingListItem[];
      error?: string;
    };
    if (!res.ok) {
      throw new Error(data.error || "Failed to load meetings.");
    }
    return data.meetings ?? [];
  }, []);

  const loadMeetings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const items = await fetchMeetings();
      setReferenceNowMs(Date.now());
      setMeetingsList(items);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load meetings.",
      );
    } finally {
      setLoading(false);
    }
  }, [fetchMeetings]);

  useEffect(() => {
    let active = true;
    fetchMeetings()
      .then((items) => {
        if (!active) return;
        setReferenceNowMs(Date.now());
        setMeetingsList(items);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Failed to load meetings.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchMeetings]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const stats = useMemo(() => {
    const weekAgoMs = referenceNowMs - 7 * 24 * 60 * 60 * 1000;
    let thisWeekCount = 0;
    let totalDurationS = 0;
    let readyCount = 0;
    let actionsMeetingsCount = 0;
    let sharedCount = 0;
    let errorCount = 0;

    for (const m of meetingsList) {
      totalDurationS += m.durationS;
      if (referenceNowMs > 0 && new Date(m.createdAt).getTime() >= weekAgoMs) {
        thisWeekCount++;
      }
      if (m.status === "ready") readyCount++;
      if (m.actions.length > 0) actionsMeetingsCount++;
      if (m.shareToken) sharedCount++;
      if (m.status === "error") errorCount++;
    }

    return {
      total: meetingsList.length,
      thisWeek: thisWeekCount,
      durationFormatted: formatTotalDuration(totalDurationS),
      readyCount,
      actionsMeetingsCount,
      sharedCount,
      errorCount,
    };
  }, [meetingsList, referenceNowMs]);

  const filteredMeetings = useMemo(() => {
    const weekAgoMs = referenceNowMs - 7 * 24 * 60 * 60 * 1000;
    const q = searchQuery.trim().toLowerCase();

    return meetingsList.filter((m) => {
      if (
        activeFilter === "recent" &&
        (referenceNowMs === 0 ||
          new Date(m.createdAt).getTime() < weekAgoMs)
      ) {
        return false;
      }
      if (activeFilter === "ready" && m.status !== "ready") return false;
      if (activeFilter === "actions" && m.actions.length === 0) return false;
      if (activeFilter === "shared" && !m.shareToken) return false;
      if (activeFilter === "error" && m.status !== "error") return false;

      if (!q) return true;
      if (m.title.toLowerCase().includes(q)) return true;
      if (m.summary?.toLowerCase().includes(q)) return true;
      if (m.decisions.some((d) => d.toLowerCase().includes(q))) return true;
      if (
        m.actions.some(
          (a) =>
            a.task.toLowerCase().includes(q) ||
            a.owner?.toLowerCase().includes(q),
        )
      ) {
        return true;
      }
      return false;
    });
  }, [activeFilter, meetingsList, referenceNowMs, searchQuery]);

  const visibleMeetings = useMemo(() => {
    if (showAllMeetings || searchQuery.trim() || activeFilter !== "all") {
      return filteredMeetings;
    }
    return filteredMeetings.slice(0, 6);
  }, [activeFilter, filteredMeetings, searchQuery, showAllMeetings]);

  const scopedMeetings = useMemo(() => {
    if (assistantScopeId === "all") return meetingsList;
    return meetingsList.filter((m) => m.id === assistantScopeId);
  }, [assistantScopeId, meetingsList]);

  const assistantResults = useMemo(() => {
    if (assistantMode.kind === "summaries") {
      return scopedMeetings.slice(0, 5).map((m) => ({
        id: m.id,
        title: m.title,
        meta: formatRelativeTime(m.createdAt, referenceNowMs),
        text:
          m.summary ??
          "Transcript saved. Open meeting to generate or view AI notes.",
      }));
    }
    if (assistantMode.kind === "decisions") {
      const items: Array<{
        id: string;
        title: string;
        meta: string;
        text: string;
      }> = [];
      for (const m of scopedMeetings) {
        for (const d of m.decisions) {
          items.push({
            id: m.id,
            title: m.title,
            meta: "Decision",
            text: d,
          });
        }
      }
      return items.slice(0, 8);
    }
    if (assistantMode.kind === "actions") {
      const items: Array<{
        id: string;
        title: string;
        meta: string;
        text: string;
      }> = [];
      for (const m of scopedMeetings) {
        for (const a of m.actions) {
          items.push({
            id: m.id,
            title: m.title,
            meta: `${a.owner ?? "Unassigned"} · ${a.deadline ?? "No deadline"}`,
            text: a.task,
          });
        }
      }
      return items.slice(0, 8);
    }
    if (assistantMode.kind === "shared_and_retry") {
      return scopedMeetings
        .filter((m) => m.shareToken || m.status === "error")
        .slice(0, 8)
        .map((m) => ({
          id: m.id,
          title: m.title,
          meta: m.status === "error" ? "Needs retry" : "Shared link active",
          text: m.summary ?? "Open meeting to view details or share link.",
        }));
    }
    if (assistantMode.kind === "search") {
      const q = assistantMode.query.trim().toLowerCase();
      if (!q) return [];
      const matches: Array<{
        id: string;
        title: string;
        meta: string;
        text: string;
      }> = [];
      for (const m of scopedMeetings) {
        if (m.summary?.toLowerCase().includes(q)) {
          matches.push({
            id: m.id,
            title: m.title,
            meta: "Summary match",
            text: m.summary,
          });
        }
        for (const d of m.decisions) {
          if (d.toLowerCase().includes(q)) {
            matches.push({
              id: m.id,
              title: m.title,
              meta: "Decision match",
              text: d,
            });
          }
        }
        for (const a of m.actions) {
          if (
            a.task.toLowerCase().includes(q) ||
            a.owner?.toLowerCase().includes(q)
          ) {
            matches.push({
              id: m.id,
              title: m.title,
              meta: `Action · ${a.owner ?? "Unassigned"}`,
              text: a.task,
            });
          }
        }
        if (
          m.title.toLowerCase().includes(q) &&
          !matches.some((item) => item.id === m.id)
        ) {
          matches.push({
            id: m.id,
            title: m.title,
            meta: formatRelativeTime(m.createdAt, referenceNowMs),
            text: m.summary ?? "Title matched your query.",
          });
        }
      }
      return matches.slice(0, 8);
    }
    return [];
  }, [assistantMode, referenceNowMs, scopedMeetings]);

  const handleAssistantSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = assistantInput.trim();
    if (!trimmed) return;
    setAssistantMode({ kind: "search", query: trimmed });
  };

  const selectFilter = (filter: FilterView) => {
    setActiveFilter(filter);
    setMobileNavOpen(false);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between p-4">
      <div className="flex flex-col gap-6">
        <div className="flex items-center justify-between px-1">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-indigo-600 text-white shadow-[0_0_20px_-4px_rgba(139,92,246,0.75)]">
              <Mic className="h-4 w-4" />
            </span>
            <span className="text-base font-semibold tracking-tight text-white">
              Meetrix AI
            </span>
          </Link>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="rounded-lg p-1 text-zinc-400 hover:bg-white/[0.06] hover:text-white lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <Button
          asChild
          className="h-10 w-full justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-purple-500 text-sm font-medium text-white shadow-[0_8px_24px_-6px_rgba(139,92,246,0.75)] transition-all hover:from-violet-500 hover:to-purple-400"
        >
          <Link href="/meetings/new">
            <Mic className="h-4 w-4" />
            New Recording
          </Link>
        </Button>

        <nav className="flex flex-col gap-5" aria-label="Workspace navigation">
          <button
            type="button"
            onClick={() => selectFilter("all")}
            className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
              activeFilter === "all"
                ? "border border-white/[0.08] bg-white/[0.06] text-white"
                : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200"
            }`}
          >
            <span className="flex items-center gap-2.5">
              <Home
                className={`h-4 w-4 ${activeFilter === "all" ? "text-violet-400" : "text-zinc-500"}`}
              />
              Home
            </span>
            <ChevronRight className="h-3.5 w-3.5 text-zinc-500" />
          </button>

          <div className="flex flex-col gap-1.5">
            <p className="px-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
              Smart Folders
            </p>
            <button
              type="button"
              onClick={() => selectFilter("recent")}
              className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-sm transition-colors ${
                activeFilter === "recent"
                  ? "border border-white/[0.08] bg-white/[0.06] text-white"
                  : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Clock className="h-4 w-4 text-zinc-500" />
                Recent
              </span>
              <span className="rounded-md bg-white/[0.05] px-2 py-0.5 font-mono text-[11px] text-zinc-400 tabular-nums">
                {stats.thisWeek}
              </span>
            </button>
            <button
              type="button"
              onClick={() => selectFilter("ready")}
              className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-sm transition-colors ${
                activeFilter === "ready"
                  ? "border border-white/[0.08] bg-white/[0.06] text-white"
                  : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Star className="h-4 w-4 text-zinc-500" />
                Ready Notes
              </span>
              <span className="rounded-md bg-white/[0.05] px-2 py-0.5 font-mono text-[11px] text-zinc-400 tabular-nums">
                {stats.readyCount}
              </span>
            </button>
          </div>

          <div className="flex flex-col gap-1.5">
            <p className="px-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
              Collections
            </p>
            <button
              type="button"
              onClick={() => selectFilter("actions")}
              className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-sm transition-colors ${
                activeFilter === "actions"
                  ? "border border-white/[0.08] bg-white/[0.06] text-white"
                  : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <FolderKanban className="h-4 w-4 text-zinc-500" />
                Action Items
              </span>
              <span className="rounded-md bg-white/[0.05] px-2 py-0.5 font-mono text-[11px] text-zinc-400 tabular-nums">
                {stats.actionsMeetingsCount}
              </span>
            </button>
            <button
              type="button"
              onClick={() => selectFilter("shared")}
              className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-sm transition-colors ${
                activeFilter === "shared"
                  ? "border border-white/[0.08] bg-white/[0.06] text-white"
                  : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Share2 className="h-4 w-4 text-zinc-500" />
                Shared Links
              </span>
              <span className="rounded-md bg-white/[0.05] px-2 py-0.5 font-mono text-[11px] text-zinc-400 tabular-nums">
                {stats.sharedCount}
              </span>
            </button>
            {stats.errorCount > 0 ? (
              <button
                type="button"
                onClick={() => selectFilter("error")}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-sm transition-colors ${
                  activeFilter === "error"
                    ? "border border-red-500/30 bg-red-500/10 text-red-200"
                    : "text-red-300/80 hover:bg-red-500/10 hover:text-red-200"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <AlertCircle className="h-4 w-4" />
                  Needs Retry
                </span>
                <span className="rounded-md bg-red-500/15 px-2 py-0.5 font-mono text-[11px] text-red-300 tabular-nums">
                  {stats.errorCount}
                </span>
              </button>
            ) : null}
          </div>
        </nav>
      </div>

      <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5 text-[11px] text-zinc-500">
        <p className="font-medium text-zinc-400">Live Privacy</p>
        <p className="mt-0.5">Audio streams live and is never stored.</p>
      </div>
    </div>
  );

  const assistantPanelContent = (
    <div className="flex h-full flex-col justify-between">
      <div className="flex flex-col border-b border-white/[0.06] p-4 gap-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white shadow-[0_0_18px_-3px_rgba(168,85,247,0.75)]">
              <Wand2 className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-white">AI Assistant</h2>
              <p className="text-[11px] text-zinc-500">gemini-3.5-flash-lite</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileAssistantOpen(false)}
            className="rounded-lg p-1 text-zinc-400 hover:bg-white/[0.06] hover:text-white xl:hidden"
            aria-label="Close AI Assistant"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <label className="sr-only" htmlFor="assistant-scope">
          Scope insights to meetings
        </label>
        <select
          id="assistant-scope"
          value={assistantScopeId}
          onChange={(e) => setAssistantScopeId(e.target.value)}
          className="h-9 w-full rounded-xl border border-white/[0.08] bg-[#0e1019] px-3 text-xs text-zinc-300 focus:border-violet-500 focus:outline-none"
        >
          <option value="all">All Meetings ({meetingsList.length})</option>
          {meetingsList.map((m) => (
            <option key={m.id} value={m.id}>
              {m.title}
            </option>
          ))}
        </select>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        {assistantMode.kind === "idle" ? (
          <div className="flex flex-col items-center pt-4 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600 to-purple-500 text-white shadow-[0_0_32px_-4px_rgba(139,92,246,0.75)]">
              <Bot className="h-7 w-7" />
            </div>
            <h3 className="mt-4 text-base font-semibold text-white">
              Ask me anything
            </h3>
            <p className="mt-1.5 max-w-[240px] text-xs leading-relaxed text-zinc-400">
              I can help you understand your recordings, find insights, and
              extract action items.
            </p>

            <div className="mt-6 flex w-full flex-col gap-2.5 text-left">
              <button
                type="button"
                onClick={() => setAssistantMode({ kind: "summaries" })}
                className="flex items-center gap-3 rounded-xl border border-indigo-500/25 bg-indigo-950/35 px-3.5 py-3 transition-colors hover:border-indigo-400/50 hover:bg-indigo-950/55"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-500/20 text-indigo-300">
                  <Clock className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-zinc-100">
                    Show me a summary of my...
                  </p>
                  <p className="truncate text-[11px] text-zinc-400">
                    Latest meetings and updates
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setAssistantMode({ kind: "decisions" })}
                className="flex items-center gap-3 rounded-xl border border-emerald-500/25 bg-emerald-950/35 px-3.5 py-3 transition-colors hover:border-emerald-400/50 hover:bg-emerald-950/55"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-zinc-100">
                    What are the key decisions...
                  </p>
                  <p className="truncate text-[11px] text-zinc-400">
                    Agreed themes and outcomes
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setAssistantMode({ kind: "actions" })}
                className="flex items-center gap-3 rounded-xl border border-violet-500/25 bg-violet-950/35 px-3.5 py-3 transition-colors hover:border-violet-400/50 hover:bg-violet-950/55"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-500/20 text-violet-300">
                  <Sparkles className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-zinc-100">
                    Open action items & tasks...
                  </p>
                  <p className="truncate text-[11px] text-zinc-400">
                    Owners and deadlines
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setAssistantMode({ kind: "shared_and_retry" })}
                className="flex items-center gap-3 rounded-xl border border-rose-500/25 bg-rose-950/35 px-3.5 py-3 transition-colors hover:border-rose-400/50 hover:bg-rose-950/55"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-rose-500/20 text-rose-300">
                  <Share2 className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-zinc-100">
                    Shared links & pending notes
                  </p>
                  <p className="truncate text-[11px] text-zinc-400">
                    Follow-ups and shared meetings
                  </p>
                </div>
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  setAssistantMode({ kind: "idle" });
                  setAssistantInput("");
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-violet-300 hover:text-violet-200"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to prompts
              </button>
              <span className="text-[11px] text-zinc-500">
                {assistantResults.length}{" "}
                {assistantResults.length === 1 ? "result" : "results"}
              </span>
            </div>

            {assistantResults.length === 0 ? (
              <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 text-center text-xs text-zinc-400">
                No matching insights found in the selected scope.
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                {assistantResults.map((item, idx) => (
                  <Link
                    key={`${item.id}-${idx}`}
                    href={`/meetings/${item.id}`}
                    className="group rounded-xl border border-white/[0.07] bg-white/[0.03] p-3 transition-colors hover:border-violet-500/40 hover:bg-white/[0.05]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold text-white group-hover:text-violet-300">
                        {item.title}
                      </span>
                      <ChevronRight className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                    </div>
                    <p className="mt-0.5 text-[10px] font-medium uppercase tracking-wider text-violet-300/80">
                      {item.meta}
                    </p>
                    <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-zinc-300">
                      {item.text}
                    </p>
                  </Link>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <form
        onSubmit={handleAssistantSubmit}
        className="border-t border-white/[0.06] p-3"
      >
        <div className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 focus-within:border-violet-500/60">
          <input
            type="text"
            value={assistantInput}
            onChange={(e) => setAssistantInput(e.target.value)}
            placeholder="Ask about your meetings..."
            className="h-8 flex-1 bg-transparent text-xs text-white placeholder:text-zinc-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!assistantInput.trim()}
            aria-label="Search meeting insights"
            className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/[0.08] text-zinc-300 transition-colors hover:bg-violet-600 hover:text-white disabled:opacity-40"
          >
            <Send className="h-3.5 w-3.5" />
          </button>
        </div>
      </form>
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col bg-[#06070d] text-foreground">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-white/[0.06] bg-[#090a11]/90 px-4 backdrop-blur-md">
        <div className="flex items-center gap-2 lg:w-52">
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/[0.06] hover:text-white lg:hidden"
            aria-label="Open navigation"
          >
            <Menu className="h-5 w-5" />
          </button>
          <Link href="/" className="flex items-center gap-2 lg:hidden">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-violet-500 to-indigo-600 text-white">
              <Mic className="h-3.5 w-3.5" />
            </span>
            <span className="text-sm font-semibold text-white">Meetrix AI</span>
          </Link>
        </div>

        <div className="relative flex w-full max-w-md items-center">
          <Search className="pointer-events-none absolute left-3 h-4 w-4 text-zinc-500" />
          <input
            ref={searchInputRef}
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search recordings..."
            aria-label="Search recordings"
            className="h-9 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] pl-9 pr-14 text-xs text-white placeholder:text-zinc-500 focus:border-violet-500/60 focus:outline-none"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-2.5 rounded px-1 text-xs text-zinc-400 hover:text-white"
              aria-label="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : (
            <kbd className="pointer-events-none absolute right-2.5 hidden rounded-md border border-white/[0.08] bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] text-zinc-400 sm:inline-block">
              ⌘ K
            </kbd>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 lg:w-52">
          <Button
            asChild
            size="sm"
            className="h-8 gap-1.5 rounded-lg bg-violet-600 text-xs text-white hover:bg-violet-500 lg:hidden"
          >
            <Link href="/meetings/new">
              <Mic className="h-3.5 w-3.5" />
              New
            </Link>
          </Button>
          <button
            type="button"
            onClick={() => setMobileAssistantOpen(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 text-xs text-zinc-300 hover:bg-white/[0.06] xl:hidden"
          >
            <Wand2 className="h-3.5 w-3.5 text-violet-400" />
            <span className="hidden sm:inline">Assistant</span>
          </button>
        </div>
      </header>

      {/* Main 3-column workspace */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left Sidebar (Desktop) */}
        <aside className="hidden w-60 shrink-0 border-r border-white/[0.06] bg-[#080910] lg:block">
          {sidebarContent}
        </aside>

        {/* Mobile Left Drawer */}
        {mobileNavOpen ? (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div className="w-64 border-r border-white/[0.08] bg-[#080910]">
              {sidebarContent}
            </div>
            <button
              type="button"
              aria-label="Close overlay"
              className="flex-1 bg-black/60 backdrop-blur-xs"
              onClick={() => setMobileNavOpen(false)}
            />
          </div>
        ) : null}

        {/* Center Dashboard Canvas */}
        <main className="dashboard-cosmic-bg flex-1 overflow-y-auto px-5 py-7 sm:px-8 lg:px-10">
          <div className="mx-auto flex w-full max-w-4xl flex-col gap-8">
            {/* Hero Greeting */}
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
              <div>
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.85)]" />
                  <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-400">
                    Dashboard
                  </span>
                </div>
                <h1 className="mt-2 text-3xl font-bold tracking-tight text-white sm:text-4xl">
                  {greeting}
                </h1>
                <p className="mt-2 max-w-lg text-sm leading-relaxed text-zinc-400">
                  Your AI-powered workspace is ready. Here&apos;s what&apos;s
                  happening across your meetings.
                </p>
              </div>

              <div className="flex items-center gap-2 self-start">
                <span className="inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.03] px-3.5 py-1.5 text-xs text-zinc-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-zinc-400" />
                  {stats.readyCount > 0
                    ? `${stats.readyCount} ready notes`
                    : "Steady pace"}
                </span>
                <button
                  type="button"
                  onClick={loadMeetings}
                  title="Refresh meetings"
                  aria-label="Refresh meetings"
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.03] text-zinc-400 transition-colors hover:bg-white/[0.08] hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* 3 Stat Cards */}
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="flex items-center gap-4 rounded-2xl border border-white/[0.07] bg-[#0d0f17]/90 px-5 py-6">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-violet-500/30 bg-violet-500/15 text-violet-300 shadow-[0_0_24px_-6px_rgba(139,92,246,0.75)]">
                  <Calendar className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
                    Total Recordings
                  </p>
                  <p className="mt-1 font-mono text-3xl font-bold tracking-tight text-white tabular-nums">
                    {loading ? "–" : stats.total}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-4 rounded-2xl border border-white/[0.07] bg-[#0d0f17]/90 px-5 py-6">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-emerald-500/30 bg-emerald-500/15 text-emerald-300 shadow-[0_0_24px_-6px_rgba(16,185,129,0.65)]">
                  <Clock className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
                    This Week
                  </p>
                  <p className="mt-1 font-mono text-3xl font-bold tracking-tight text-white tabular-nums">
                    {loading ? "–" : stats.thisWeek}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-4 rounded-2xl border border-white/[0.07] bg-[#0d0f17]/90 px-5 py-6">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-amber-500/30 bg-amber-500/15 text-amber-300 shadow-[0_0_24px_-6px_rgba(245,158,11,0.65)]">
                  <Timer className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
                    Total Duration
                  </p>
                  <p className="mt-1 font-mono text-3xl font-bold leading-none tracking-tight text-white tabular-nums">
                    {loading ? (
                      "–"
                    ) : (
                      <>
                        {stats.durationFormatted.primary}
                        {stats.durationFormatted.secondary ? (
                          <span className="ml-1.5 text-2xl text-zinc-300">
                            {stats.durationFormatted.secondary}
                          </span>
                        ) : null}
                      </>
                    )}
                  </p>
                </div>
              </div>
            </div>

            {/* Recent Recordings / Meetings */}
            <section className="flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <h2 className="text-xl font-semibold tracking-tight text-white">
                    {searchQuery.trim()
                      ? `Search results (${filteredMeetings.length})`
                      : FILTER_LABELS[activeFilter]}
                  </h2>
                  {activeFilter !== "all" ? (
                    <button
                      type="button"
                      onClick={() => setActiveFilter("all")}
                      className="rounded-lg border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 text-[11px] text-zinc-400 hover:text-white"
                    >
                      Clear
                    </button>
                  ) : null}
                </div>

                {activeFilter === "all" && filteredMeetings.length > 6 ? (
                  <button
                    type="button"
                    onClick={() => setShowAllMeetings((prev) => !prev)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-zinc-400 transition-colors hover:text-white"
                  >
                    {showAllMeetings ? "Show recent" : "View all"}
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>

              {loading ? (
                <div className="grid gap-4 md:grid-cols-2">
                  {[0, 1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className="flex flex-col gap-3 rounded-2xl border border-white/[0.07] bg-[#0d0f17]/90 p-5"
                    >
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 animate-pulse rounded-xl bg-white/[0.06]" />
                        <div className="flex-1 space-y-2">
                          <div className="h-4 w-2/3 animate-pulse rounded bg-white/[0.08]" />
                          <div className="h-3 w-1/3 animate-pulse rounded bg-white/[0.05]" />
                        </div>
                      </div>
                      <div className="h-4 w-full animate-pulse rounded bg-white/[0.05]" />
                    </div>
                  ))}
                </div>
              ) : error ? (
                <Alert
                  variant="destructive"
                  className="rounded-2xl border-recording/40 bg-recording/10"
                >
                  <AlertCircle className="h-4 w-4" />
                  <AlertTitle>Unable to load meetings</AlertTitle>
                  <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
                    <span>{error}</span>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={loadMeetings}
                      className="gap-1.5 rounded-xl"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Retry
                    </Button>
                  </AlertDescription>
                </Alert>
              ) : visibleMeetings.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-white/[0.07] bg-[#0d0f17]/90 py-14 text-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-violet-500/30 bg-violet-500/15 text-violet-300 shadow-[0_0_24px_-6px_rgba(139,92,246,0.7)]">
                    <Mic className="h-5 w-5" />
                  </div>
                  <h3 className="text-base font-medium text-white">
                    {meetingsList.length === 0
                      ? "No meetings recorded yet"
                      : "No meetings match this filter"}
                  </h3>
                  <p className="max-w-md text-sm text-zinc-400">
                    {meetingsList.length === 0
                      ? "Start a new recording to capture microphone or browser tab audio with real-time speaker diarization."
                      : "Try clearing your search or choosing another folder in the sidebar."}
                  </p>
                  {meetingsList.length === 0 ? (
                    <Button
                      asChild
                      className="mt-2 gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-purple-500 text-white hover:from-violet-500 hover:to-purple-400"
                    >
                      <Link href="/meetings/new">
                        <Mic className="h-4 w-4" />
                        New Recording
                      </Link>
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => {
                        setActiveFilter("all");
                        setSearchQuery("");
                      }}
                      className="mt-2 rounded-xl"
                    >
                      Reset filters
                    </Button>
                  )}
                </div>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {visibleMeetings.map((m) => (
                    <Link
                      key={m.id}
                      href={`/meetings/${m.id}`}
                      className="group flex flex-col justify-between gap-4 rounded-2xl border border-white/[0.07] bg-[#0d0f17]/90 p-5 transition-all hover:border-violet-500/40 hover:bg-[#121522]"
                    >
                      <div className="flex flex-col gap-3">
                        <div className="flex items-start gap-3.5">
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.04] text-zinc-300 transition-colors group-hover:border-violet-500/30 group-hover:bg-violet-500/15 group-hover:text-violet-300">
                            <Play className="h-4 w-4 translate-x-0.5" />
                          </span>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <h3 className="truncate text-base font-semibold tracking-tight text-white group-hover:text-violet-300">
                                {m.title}
                              </h3>
                              <ChevronRight className="h-4 w-4 shrink-0 text-zinc-600 transition-transform group-hover:translate-x-0.5 group-hover:text-zinc-300" />
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                              <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                                <Clock className="h-3 w-3 text-zinc-500" />
                                {formatDurationSeconds(m.durationS)}
                              </span>
                              <span className="text-zinc-600">•</span>
                              <span>
                                {formatRelativeTime(m.createdAt, referenceNowMs)}
                              </span>
                            </div>
                          </div>
                        </div>

                        <p className="line-clamp-2 text-xs leading-relaxed text-zinc-400">
                          {m.summary ??
                            "Transcript saved. Open meeting to generate or view AI notes."}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-2 border-t border-white/[0.05] pt-3 text-[11px] text-zinc-400">
                        <div className="flex items-center gap-3">
                          <span className="inline-flex items-center gap-1">
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                            {m.decisions.length}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <ListChecks className="h-3.5 w-3.5 text-violet-400" />
                            {m.actions.length}
                          </span>
                          {m.shareToken ? (
                            <span className="inline-flex items-center gap-1 text-indigo-300">
                              <Share2 className="h-3 w-3" />
                              Shared
                            </span>
                          ) : null}
                        </div>

                        {m.status === "ready" ? (
                          <Badge className="border border-emerald-500/25 bg-emerald-500/10 text-[10px] text-emerald-300">
                            Ready
                          </Badge>
                        ) : m.status === "processing" ? (
                          <Badge
                            variant="secondary"
                            className="bg-white/[0.06] text-[10px] text-zinc-300"
                          >
                            Processing
                          </Badge>
                        ) : (
                          <Badge className="border border-red-500/35 bg-red-500/15 text-[10px] text-red-300">
                            Needs retry
                          </Badge>
                        )}
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </section>
          </div>
        </main>

        {/* Right AI Assistant Panel (Desktop) */}
        <aside className="hidden w-[330px] shrink-0 border-l border-white/[0.06] bg-[#080910] xl:block">
          {assistantPanelContent}
        </aside>

        {/* Mobile/Tablet AI Assistant Drawer */}
        {mobileAssistantOpen ? (
          <div className="fixed inset-0 z-50 flex justify-end xl:hidden">
            <button
              type="button"
              aria-label="Close AI Assistant overlay"
              className="flex-1 bg-black/60 backdrop-blur-xs"
              onClick={() => setMobileAssistantOpen(false)}
            />
            <div className="w-80 max-w-full border-l border-white/[0.08] bg-[#080910]">
              {assistantPanelContent}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
