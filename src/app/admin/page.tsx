"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  Award,
  CheckCircle2,
  Clock,
  Edit3,
  ExternalLink,
  GraduationCap,
  ListPlus,
  MonitorPlay,
  Play,
  Plus,
  Printer,
  QrCode,
  Radio,
  RotateCcw,
  Search,
  Settings,
  SkipForward,
  Square,
  Trash2,
  UserCheck,
  Users,
  Volume2,
  X,
} from "lucide-react";
import { useCeremonySocket } from "@/hooks/useCeremonySocket";
import type { GraduateDTO, GraduateStatus } from "@/types/ceremony";
import { GraduateFormModal } from "@/components/admin/GraduateFormModal";
import { QrCodeModal } from "@/components/admin/QrCodeModal";
import { PrintAllQrSheet } from "@/components/admin/PrintAllQrSheet";

const STATUS_BADGE: Record<
  GraduateStatus,
  { label: string; className: string }
> = {
  REGISTERED: {
    label: "Registered",
    className: "bg-slate-100 text-slate-700 ring-slate-200",
  },
  ON_DECK: {
    label: "On Deck",
    className: "bg-amber-100 text-amber-800 ring-amber-300",
  },
  ON_STAGE: {
    label: "On Stage",
    className: "bg-indigo-100 text-indigo-800 ring-indigo-300",
  },
  COMPLETED: {
    label: "Completed",
    className: "bg-emerald-100 text-emerald-800 ring-emerald-300",
  },
};

export default function AdminPage() {
  const { snapshot, connected, loading, refresh, sendControl } =
    useCeremonySocket();

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<GraduateStatus | "ALL">(
    "ALL"
  );
  const [formOpen, setFormOpen] = useState(false);
  const [editingGraduate, setEditingGraduate] = useState<GraduateDTO | null>(
    null
  );
  const [qrGraduate, setQrGraduate] = useState<GraduateDTO | null>(null);
  const [printAllOpen, setPrintAllOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [institutionInput, setInstitutionInput] = useState("");
  const [titleInput, setTitleInput] = useState("");
  const [savingSettings, setSavingSettings] = useState(false);
  const [toast, setToast] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);

  const showToast = (text: string, type: "success" | "error" = "success") => {
    setToast({ text, type });
    setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3500);
  };

  const filteredGraduates = useMemo(() => {
    const list = snapshot?.graduates ?? [];
    return list.filter((g) => {
      if (statusFilter !== "ALL" && g.status !== statusFilter) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        g.fullName.toLowerCase().includes(q) ||
        g.course.toLowerCase().includes(q) ||
        g.qrCode.toLowerCase().includes(q) ||
        (g.honors?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [snapshot?.graduates, searchQuery, statusFilter]);

  const handleControl = async (
    key: string,
    action: string,
    payload?: Record<string, unknown>,
    successMsg?: string
  ) => {
    setBusyAction(key);
    const res = await sendControl(action, payload);
    setBusyAction(null);
    if (!res.ok) {
      showToast(res.error || "Action failed.", "error");
    } else if (successMsg) {
      showToast(successMsg, "success");
    }
  };

  const handleDeleteGraduate = async (grad: GraduateDTO) => {
    if (
      !window.confirm(
        `Delete ${grad.fullName} (${grad.qrCode})? This removes their photo and audio files permanently.`
      )
    ) {
      return;
    }

    setBusyAction(`delete-${grad.id}`);
    try {
      const res = await fetch(`/api/graduates/${grad.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        showToast(data.error || "Failed to delete graduate.", "error");
      } else {
        showToast(`Deleted ${grad.fullName}.`);
        refresh();
      }
    } catch {
      showToast("Network error while deleting.", "error");
    } finally {
      setBusyAction(null);
    }
  };

  const openSettings = () => {
    setInstitutionInput(
      snapshot?.ceremony.institutionName ?? "GradScan University"
    );
    setTitleInput(
      snapshot?.ceremony.ceremonyTitle ?? "2026 Commencement Exercises"
    );
    setSettingsOpen(true);
  };

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await fetch("/api/ceremony", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          institutionName: institutionInput,
          ceremonyTitle: titleInput,
        }),
      });
      if (!res.ok) {
        showToast("Failed to save ceremony settings.", "error");
      } else {
        showToast("Ceremony settings updated.");
        setSettingsOpen(false);
      }
    } catch {
      showToast("Network error saving settings.", "error");
    } finally {
      setSavingSettings(false);
    }
  };

  const toggleAudioPreview = (grad: GraduateDTO) => {
    if (!grad.audioUrl) return;
    if (playingId === grad.id && previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.currentTime = 0;
      setPlayingId(null);
      return;
    }
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
    }
    const audio = new Audio(grad.audioUrl);
    previewAudioRef.current = audio;
    setPlayingId(grad.id);
    audio.onended = () => setPlayingId(null);
    audio.onerror = () => {
      setPlayingId(null);
      showToast("Unable to play audio file.", "error");
    };
    audio.play().catch(() => {
      setPlayingId(null);
      showToast("Audio playback blocked by browser.", "error");
    });
  };

  const handleResetAll = async () => {
    if (
      !window.confirm(
        "Reset ALL graduates back to Registered status and clear the stage? (Graduates, photos, and audio will be kept.)"
      )
    ) {
      return;
    }
    await handleControl(
      "resetAll",
      "resetAll",
      undefined,
      "All graduate statuses have been reset."
    );
  };

  const ceremony = snapshot?.ceremony ?? {
    id: 1,
    institutionName: "GradScan University",
    ceremonyTitle: "2026 Commencement Exercises",
    currentGraduateId: null,
    isPaused: false,
    updatedAt: "",
  };

  const currentGraduate = snapshot?.currentGraduate ?? null;
  const queue = snapshot?.queue ?? [];

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-slate-950 text-white shadow-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400 ring-1 ring-amber-400/40"
            >
              <GraduationCap className="h-6 w-6" />
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight sm:text-lg">
                  GradScan Admin
                </h1>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-medium">
                  <Radio
                    className={`h-3 w-3 ${
                      connected
                        ? "text-emerald-400 animate-pulse"
                        : "text-rose-400"
                    }`}
                  />
                  {connected ? "Live" : "Offline"}
                </span>
              </div>
              <p className="text-xs text-slate-400">
                {ceremony.institutionName} • {ceremony.ceremonyTitle}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openSettings}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10"
            >
              <Settings className="h-3.5 w-3.5" />
              Ceremony Info
            </button>
            <Link
              href="/scan"
              target="_blank"
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/30 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25"
            >
              <QrCode className="h-3.5 w-3.5" />
              Scanner
              <ExternalLink className="h-3 w-3 opacity-70" />
            </Link>
            <Link
              href="/stage"
              target="_blank"
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400"
            >
              <MonitorPlay className="h-3.5 w-3.5" />
              Launch Stage
              <ExternalLink className="h-3 w-3 opacity-70" />
            </Link>
          </div>
        </div>
      </header>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed right-5 bottom-5 z-50">
          <div
            className={`flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-medium shadow-xl ring-1 ${
              toast.type === "error"
                ? "bg-rose-600 text-white ring-rose-500"
                : "bg-slate-900 text-white ring-slate-700"
            }`}
          >
            <span>{toast.text}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="ml-1 opacity-75 hover:opacity-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {/* Metrics Row */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Graduates
              <Users className="h-4 w-4 text-slate-400" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900">
              {snapshot?.stats.total ?? 0}
            </p>
          </div>
          <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 shadow-2xs">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-amber-800">
              On Deck Queue
              <Clock className="h-4 w-4 text-amber-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-amber-900">
              {snapshot?.stats.onDeck ?? 0}
            </p>
          </div>
          <div className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-4 shadow-2xs">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-indigo-800">
              On Stage
              <MonitorPlay className="h-4 w-4 text-indigo-600" />
            </div>
            <p className="mt-2 truncate text-base font-bold text-indigo-950">
              {currentGraduate ? currentGraduate.fullName : "Standby"}
            </p>
          </div>
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 shadow-2xs">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-emerald-800">
              Completed
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-emerald-900">
              {snapshot?.stats.completed ?? 0}
            </p>
          </div>
        </section>

        {/* Live Ceremony Control Grid */}
        <section className="grid gap-6 lg:grid-cols-12">
          {/* Now On Stage Card */}
          <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-950 p-6 text-white shadow-md lg:col-span-5">
            <div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 rounded-full bg-amber-500/20 px-3 py-1 text-xs font-bold uppercase tracking-wider text-amber-300 ring-1 ring-amber-400/40">
                  <MonitorPlay className="h-3.5 w-3.5" />
                  Live On Stage
                </span>
                {currentGraduate && (
                  <span className="font-mono text-xs text-slate-400">
                    {currentGraduate.qrCode}
                  </span>
                )}
              </div>

              {currentGraduate ? (
                <div className="mt-5 flex items-center gap-4">
                  <div className="h-28 w-24 shrink-0 overflow-hidden rounded-xl border-2 border-amber-400/70 bg-slate-800">
                    {currentGraduate.photoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={currentGraduate.photoUrl}
                        alt={currentGraduate.fullName}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center font-serif text-2xl font-bold text-amber-300">
                        {currentGraduate.fullName
                          .split(" ")
                          .map((p) => p[0])
                          .slice(0, 2)
                          .join("")}
                      </div>
                    )}
                  </div>
                  <div className="min-w-0">
                    <h2 className="truncate font-serif text-2xl font-bold text-white">
                      {currentGraduate.fullName}
                    </h2>
                    <p className="mt-1 text-sm text-slate-300">
                      {currentGraduate.course}
                    </p>
                    {currentGraduate.honors && (
                      <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2.5 py-0.5 text-xs font-semibold text-amber-300">
                        <Award className="h-3.5 w-3.5" />
                        {currentGraduate.honors}
                      </span>
                    )}
                  </div>
                </div>
              ) : (
                <div className="mt-6 rounded-xl border border-dashed border-white/15 bg-white/5 px-4 py-8 text-center">
                  <p className="text-sm font-medium text-slate-300">
                    Stage is currently on Standby
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    Scan graduates on <code className="text-amber-300">/scan</code>{" "}
                    or click <strong>Next Graduate</strong> when ready.
                  </p>
                </div>
              )}
            </div>

            <div className="mt-6 space-y-2.5 border-t border-white/10 pt-5">
              <button
                type="button"
                disabled={busyAction === "next" || queue.length === 0}
                onClick={() =>
                  handleControl(
                    "next",
                    "next",
                    undefined,
                    "Advanced to next graduate on stage."
                  )
                }
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-3 text-sm font-bold text-slate-950 shadow-sm transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
              >
                <SkipForward className="h-4 w-4" />
                {queue.length > 0
                  ? `Next Graduate: ${queue[0].fullName}`
                  : "No Graduates On Deck"}
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={!currentGraduate || busyAction === "replayAudio"}
                  onClick={() =>
                    handleControl(
                      "replayAudio",
                      "replayAudio",
                      undefined,
                      "Replaying audio on Stage screen."
                    )
                  }
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-xs font-semibold text-white transition hover:bg-white/15 disabled:opacity-40"
                >
                  <Volume2 className="h-3.5 w-3.5 text-amber-300" />
                  Replay Stage Audio
                </button>
                <button
                  type="button"
                  disabled={!currentGraduate || busyAction === "clearStage"}
                  onClick={() =>
                    handleControl(
                      "clearStage",
                      "clearStage",
                      { destination: "COMPLETED" },
                      "Stage cleared and graduate marked completed."
                    )
                  }
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/10 disabled:opacity-40"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  Finish & Clear Stage
                </button>
              </div>
            </div>
          </div>

          {/* Live On Deck Queue */}
          <div className="flex flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
              <div>
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                  <Clock className="h-5 w-5 text-amber-600" />
                  Live &ldquo;On Deck&rdquo; Queue
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                    {queue.length}
                  </span>
                </h2>
                <p className="text-xs text-slate-500">
                  Updates in real time as ushers scan QR passes on /scan.
                </p>
              </div>
              <button
                type="button"
                onClick={handleResetAll}
                disabled={busyAction === "resetAll"}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Ceremony Statuses
              </button>
            </div>

            {queue.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center py-12 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                  <QrCode className="h-6 w-6" />
                </div>
                <p className="mt-3 text-sm font-semibold text-slate-700">
                  The On Deck queue is empty
                </p>
                <p className="mt-1 max-w-sm text-xs text-slate-500">
                  Scan a graduate&apos;s QR code from <strong>/scan</strong> or
                  click <strong>Queue</strong> next to any graduate below.
                </p>
              </div>
            ) : (
              <ul className="mt-4 divide-y divide-slate-100 overflow-y-auto max-h-80 pr-1">
                {queue.map((grad, idx) => (
                  <li
                    key={grad.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                          idx === 0
                            ? "bg-amber-500 text-slate-950"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-slate-100 ring-1 ring-slate-200">
                        {grad.photoUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={grad.photoUrl}
                            alt={grad.fullName}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-xs font-bold text-slate-500">
                            {grad.fullName[0]}
                          </div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="truncate text-sm font-bold text-slate-900">
                            {grad.fullName}
                          </p>
                          {idx === 0 && (
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-800">
                              Next Up
                            </span>
                          )}
                        </div>
                        <p className="truncate text-xs text-slate-500">
                          {grad.course}
                          {grad.honors ? ` • ${grad.honors}` : ""}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() =>
                          handleControl(`up-${grad.id}`, "moveQueue", {
                            graduateId: grad.id,
                            direction: "up",
                          })
                        }
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-30"
                        title="Move up"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === queue.length - 1}
                        onClick={() =>
                          handleControl(`down-${grad.id}`, "moveQueue", {
                            graduateId: grad.id,
                            direction: "down",
                          })
                        }
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-30"
                        title="Move down"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleControl(
                            `promote-${grad.id}`,
                            "promote",
                            { graduateId: grad.id },
                            `${grad.fullName} is now on stage.`
                          )
                        }
                        className="ml-1 inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                        title="Send directly to stage"
                      >
                        <MonitorPlay className="h-3.5 w-3.5 text-amber-400" />
                        Stage Now
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleControl(
                            `remove-${grad.id}`,
                            "removeFromQueue",
                            { graduateId: grad.id },
                            `Removed ${grad.fullName} from queue.`
                          )
                        }
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        title="Remove from queue"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* Graduates Management Section */}
        <section className="rounded-2xl border border-slate-200 bg-white shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-6 py-5">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Graduates Roster &amp; QR Badges
              </h2>
              <p className="text-xs text-slate-500">
                Manage graduate profiles, portrait photos, audio announcements,
                and printable QR codes.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={(snapshot?.graduates.length ?? 0) === 0}
                onClick={() => setPrintAllOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                <Printer className="h-4 w-4" />
                Print All QR Codes
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingGraduate(null);
                  setFormOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-slate-800"
              >
                <Plus className="h-4 w-4" />
                Add Graduate
              </button>
            </div>
          </div>

          {/* Search & Status Filters */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-6 py-3.5">
            <div className="relative w-full sm:max-w-xs">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name, course, honors, or QR..."
                className="w-full rounded-xl border border-slate-300 bg-white py-2 pr-3 pl-9 text-xs text-slate-900 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                ["ALL", "REGISTERED", "ON_DECK", "ON_STAGE", "COMPLETED"] as const
              ).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                    statusFilter === st
                      ? "bg-slate-900 text-white"
                      : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100"
                  }`}
                >
                  {st === "ALL" ? "All" : STATUS_BADGE[st].label}
                </button>
              ))}
            </div>
          </div>

          {/* Graduates Table */}
          {loading ? (
            <div className="p-12 text-center text-sm text-slate-500">
              Loading graduates...
            </div>
          ) : filteredGraduates.length === 0 ? (
            <div className="p-12 text-center">
              <p className="text-sm font-medium text-slate-700">
                No graduates match your filter.
              </p>
              <button
                type="button"
                onClick={() => {
                  setEditingGraduate(null);
                  setFormOpen(true);
                }}
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
              >
                <Plus className="h-4 w-4" />
                Add First Graduate
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-6 py-3">Graduate</th>
                    <th className="px-4 py-3">Course &amp; Honors</th>
                    <th className="px-4 py-3">QR ID</th>
                    <th className="px-4 py-3">Audio</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-6 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredGraduates.map((grad) => {
                    const badge = STATUS_BADGE[grad.status];
                    return (
                      <tr key={grad.id} className="hover:bg-slate-50/70">
                        <td className="px-6 py-3.5">
                          <div className="flex items-center gap-3">
                            <div className="h-11 w-11 shrink-0 overflow-hidden rounded-xl bg-slate-200 ring-1 ring-slate-200">
                              {grad.photoUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={grad.photoUrl}
                                  alt={grad.fullName}
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center font-serif text-sm font-bold text-slate-500">
                                  {grad.fullName
                                    .split(" ")
                                    .map((p) => p[0])
                                    .slice(0, 2)
                                    .join("")}
                                </div>
                              )}
                            </div>
                            <div className="font-semibold text-slate-900">
                              {grad.fullName}
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-3.5">
                          <p className="text-xs font-medium text-slate-800">
                            {grad.course}
                          </p>
                          {grad.honors && (
                            <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200">
                              <Award className="h-3 w-3" />
                              {grad.honors}
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-3.5">
                          <span className="rounded-md bg-slate-100 px-2 py-1 font-mono text-xs font-semibold text-slate-700">
                            {grad.qrCode}
                          </span>
                        </td>

                        <td className="px-4 py-3.5">
                          {grad.audioUrl ? (
                            <button
                              type="button"
                              onClick={() => toggleAudioPreview(grad)}
                              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                                playingId === grad.id
                                  ? "bg-amber-500 text-slate-950"
                                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                              }`}
                            >
                              {playingId === grad.id ? (
                                <>
                                  <Square className="h-3 w-3 fill-current" />
                                  Stop
                                </>
                              ) : (
                                <>
                                  <Play className="h-3 w-3 fill-current" />
                                  Play
                                </>
                              )}
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400">
                              No audio
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                        </td>

                        <td className="px-6 py-3.5">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setQrGraduate(grad)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                              title="View / Download QR Pass"
                            >
                              <QrCode className="h-3.5 w-3.5 text-amber-600" />
                              QR
                            </button>

                            {grad.status === "REGISTERED" ? (
                              <button
                                type="button"
                                onClick={() =>
                                  handleControl(
                                    `enqueue-${grad.id}`,
                                    "enqueue",
                                    { qrCode: grad.qrCode },
                                    `Added ${grad.fullName} to On Deck queue.`
                                  )
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                                title="Add to On Deck Queue"
                              >
                                <ListPlus className="h-3.5 w-3.5" />
                                Queue
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  handleControl(
                                    `reset-${grad.id}`,
                                    "resetGraduate",
                                    { graduateId: grad.id },
                                    `Reset ${grad.fullName} to Registered.`
                                  )
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
                                title="Reset status back to Registered"
                              >
                                <UserCheck className="h-3.5 w-3.5" />
                                Reset
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                setEditingGraduate(grad);
                                setFormOpen(true);
                              }}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                              title="Edit graduate"
                            >
                              <Edit3 className="h-4 w-4" />
                            </button>

                            <button
                              type="button"
                              disabled={busyAction === `delete-${grad.id}`}
                              onClick={() => handleDeleteGraduate(grad)}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                              title="Delete graduate"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>

      {/* Add / Edit Graduate Modal */}
      {formOpen && (
        <GraduateFormModal
          graduate={editingGraduate}
          onClose={() => {
            setFormOpen(false);
            setEditingGraduate(null);
          }}
          onSaved={() => {
            showToast(
              editingGraduate
                ? "Graduate updated successfully."
                : "Graduate added successfully."
            );
            refresh();
          }}
        />
      )}

      {/* Single QR Code Modal */}
      {qrGraduate && (
        <QrCodeModal
          graduate={qrGraduate}
          ceremony={ceremony}
          onClose={() => setQrGraduate(null)}
        />
      )}

      {/* Print All QR Badges Modal */}
      {printAllOpen && snapshot && (
        <PrintAllQrSheet
          graduates={snapshot.graduates}
          ceremony={ceremony}
          onClose={() => setPrintAllOpen(false)}
        />
      )}

      {/* Ceremony Settings Modal */}
      {settingsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                Ceremony Display Settings
              </h3>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={saveSettings} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                  Institution Name
                </label>
                <input
                  type="text"
                  required
                  value={institutionInput}
                  onChange={(e) => setInstitutionInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                  Ceremony Title
                </label>
                <input
                  type="text"
                  required
                  value={titleInput}
                  onChange={(e) => setTitleInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {savingSettings ? "Saving..." : "Save Settings"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
