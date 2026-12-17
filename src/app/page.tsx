"use client";

import Link from "next/link";
import {
  GraduationCap,
  MonitorPlay,
  QrCode,
  Radio,
  ShieldCheck,
  Users,
  ArrowRight,
  Clock,
  CheckCircle2,
} from "lucide-react";
import { useCeremonySocket } from "@/hooks/useCeremonySocket";

export default function HomePage() {
  const { snapshot, connected } = useCeremonySocket();

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 text-white">
      <div className="mx-auto max-w-6xl px-6 py-12">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-6">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/20 text-amber-400 ring-1 ring-amber-400/40">
              <GraduationCap className="h-7 w-7" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">GradScan</h1>
              <p className="text-sm text-slate-400">
                {snapshot?.ceremony.institutionName ?? "GradScan University"} •{" "}
                {snapshot?.ceremony.ceremonyTitle ??
                  "2026 Commencement Exercises"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-1.5 text-xs font-medium">
            <Radio
              className={`h-3.5 w-3.5 ${
                connected ? "text-emerald-400 animate-pulse" : "text-rose-400"
              }`}
            />
            <span className={connected ? "text-emerald-300" : "text-rose-300"}>
              {connected ? "Live WebSocket Connected" : "Connecting..."}
            </span>
          </div>
        </header>

        {/* Hero */}
        <section className="py-12">
          <p className="mb-3 inline-flex items-center gap-2 rounded-full bg-amber-500/15 px-3.5 py-1 text-xs font-semibold uppercase tracking-widest text-amber-300 ring-1 ring-amber-400/30">
            QR-Powered Live Ceremony Automation
          </p>
          <h2 className="max-w-3xl text-4xl font-bold tracking-tight sm:text-5xl">
            Seamless stage transitions from QR check-in to LED wall.
          </h2>
          <p className="mt-4 max-w-2xl text-base text-slate-300">
            Manage graduates and printable QR passes, scan arrivals into a
            duplicate-proof live queue from any phone, and present synchronized
            portraits and pre-recorded name announcements on the ceremony stage.
          </p>

          {/* Live Stats Strip */}
          {snapshot && (
            <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-slate-400">
                  <Users className="h-4 w-4 text-sky-400" />
                  Total Graduates
                </div>
                <p className="mt-2 text-3xl font-bold">{snapshot.stats.total}</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-slate-400">
                  <Clock className="h-4 w-4 text-amber-400" />
                  On Deck Queue
                </div>
                <p className="mt-2 text-3xl font-bold text-amber-300">
                  {snapshot.stats.onDeck}
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-slate-400">
                  <MonitorPlay className="h-4 w-4 text-indigo-400" />
                  On Stage Now
                </div>
                <p className="mt-2 truncate text-lg font-semibold text-white">
                  {snapshot.currentGraduate
                    ? snapshot.currentGraduate.fullName
                    : "Standby"}
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-slate-400">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  Completed
                </div>
                <p className="mt-2 text-3xl font-bold text-emerald-300">
                  {snapshot.stats.completed}
                </p>
              </div>
            </div>
          )}
        </section>

        {/* Three Main Routes */}
        <section className="grid gap-6 md:grid-cols-3">
          <Link
            href="/admin"
            className="group relative flex flex-col justify-between rounded-3xl border border-white/10 bg-white/[0.06] p-7 transition hover:-translate-y-1 hover:border-amber-400/50 hover:bg-white/[0.1]"
          >
            <div>
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/30">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <h3 className="mt-5 text-xl font-bold">Admin Control</h3>
              <p className="mt-1 font-mono text-xs text-amber-300/90">/admin</p>
              <p className="mt-3 text-sm leading-relaxed text-slate-300">
                Add & edit graduates, upload portraits, upload or record voice
                announcements, download/print QR badges, and direct the live
                queue.
              </p>
            </div>
            <div className="mt-6 flex items-center gap-2 text-sm font-semibold text-amber-300">
              Open Admin Console
              <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" />
            </div>
          </Link>

          <Link
            href="/scan"
            className="group relative flex flex-col justify-between rounded-3xl border border-white/10 bg-white/[0.06] p-7 transition hover:-translate-y-1 hover:border-emerald-400/50 hover:bg-white/[0.1]"
          >
            <div>
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/30">
                <QrCode className="h-6 w-6" />
              </div>
              <h3 className="mt-5 text-xl font-bold">Usher QR Scanner</h3>
              <p className="mt-1 font-mono text-xs text-emerald-300/90">
                /scan
              </p>
              <p className="mt-3 text-sm leading-relaxed text-slate-300">
                Mobile-friendly camera scanner with duplicate-scan protection
                that queues verified graduates to On Deck over WebSocket.
              </p>
            </div>
            <div className="mt-6 flex items-center gap-2 text-sm font-semibold text-emerald-300">
              Launch Scanner
              <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" />
            </div>
          </Link>

          <Link
            href="/stage"
            className="group relative flex flex-col justify-between rounded-3xl border border-white/10 bg-white/[0.06] p-7 transition hover:-translate-y-1 hover:border-sky-400/50 hover:bg-white/[0.1]"
          >
            <div>
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/30">
                <MonitorPlay className="h-6 w-6" />
              </div>
              <h3 className="mt-5 text-xl font-bold">Stage Presentation</h3>
              <p className="mt-1 font-mono text-xs text-sky-300/90">/stage</p>
              <p className="mt-3 text-sm leading-relaxed text-slate-300">
                Fullscreen projector & LED wall display with instant Socket.io
                updates, graduate spotlight visuals, and automated audio
                announcements.
              </p>
            </div>
            <div className="mt-6 flex items-center gap-2 text-sm font-semibold text-sky-300">
              Open Stage View
              <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" />
            </div>
          </Link>
        </section>
      </div>
    </div>
  );
}
