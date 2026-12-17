"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Award,
  GraduationCap,
  Maximize2,
  Minimize2,
  PauseCircle,
  Radio,
  RotateCcw,
  Settings,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useCeremonySocket } from "@/hooks/useCeremonySocket";
import type { StageAnnouncementEvent } from "@/types/ceremony";

// Minimal 1-sample silent WAV used to genuinely unlock HTMLAudioElement autoplay on Standby click
const SILENT_WAV_DATA_URI =
  "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";

export default function StagePage() {
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [muted, setMuted] = useState(false);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [audioNotice, setAudioNotice] = useState<string | null>(null);
  const [announcementNonce, setAnnouncementNonce] = useState<string>("init");

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const mutedRef = useRef(muted);
  const playSeqRef = useRef(0);

  useEffect(() => {
    mutedRef.current = muted;
    if (audioRef.current) {
      audioRef.current.muted = muted;
    }
  }, [muted]);

  const playGraduateAudio = useCallback(async (audioUrl: string | null) => {
    const audio = audioRef.current;
    if (!audio) return;

    const seq = ++playSeqRef.current;

    if (!audioUrl) {
      audio.pause();
      setIsPlayingAudio(false);
      return;
    }

    try {
      audio.pause();
      const targetAbsolute = new URL(audioUrl, window.location.origin).href;
      if (audio.src !== targetAbsolute) {
        audio.src = audioUrl;
        audio.load();
      }
      audio.currentTime = 0;
      audio.muted = mutedRef.current;
      await audio.play();
      if (playSeqRef.current !== seq) return;
      setAudioUnlocked(true);
      setAudioNotice(null);
      setIsPlayingAudio(true);
    } catch (err) {
      if (playSeqRef.current !== seq) return;
      if (err instanceof DOMException && err.name === "AbortError") return;
      setIsPlayingAudio(false);
      setAudioUnlocked(false);
      setAudioNotice(
        "Browser paused audio autoplay. Click anywhere on the stage screen to enable audio."
      );
    }
  }, []);

  const handleStageAnnouncement = useCallback(
    (event: StageAnnouncementEvent) => {
      setAnnouncementNonce(event.nonce);
      void playGraduateAudio(event.graduate.audioUrl);
    },
    [playGraduateAudio]
  );

  const { snapshot, connected } = useCeremonySocket({
    onStageAnnouncement: handleStageAnnouncement,
  });

  const currentGraduate = snapshot?.currentGraduate ?? null;
  const ceremony = snapshot?.ceremony;

  // Stop audio immediately if stage is cleared or reset
  useEffect(() => {
    if (!currentGraduate && audioRef.current) {
      playSeqRef.current++;
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      setIsPlayingAudio(false);
    }
  }, [currentGraduate]);

  useEffect(() => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
    };
    const handleFsChange = () => {
      setIsFullscreen(Boolean(doc.fullscreenElement || doc.webkitFullscreenElement));
    };
    document.addEventListener("fullscreenchange", handleFsChange);
    document.addEventListener("webkitfullscreenchange", handleFsChange);
    return () => {
      document.removeEventListener("fullscreenchange", handleFsChange);
      document.removeEventListener("webkitfullscreenchange", handleFsChange);
    };
  }, []);

  const unlockAudio = async () => {
    setAudioUnlocked(true);
    setAudioNotice(null);

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        if (ctx.state === "suspended") {
          await ctx.resume();
        }
        void ctx.close().catch(() => {});
      }
    } catch {
      // Ignore AudioContext unlock errors
    }

    const audio = audioRef.current;
    if (!audio) return;

    const currentUrl = snapshot?.currentGraduate?.audioUrl ?? null;
    if (currentUrl) {
      await playGraduateAudio(currentUrl);
    } else {
      // Prime the HTMLAudioElement with a silent WAV inside the user gesture
      try {
        audio.muted = true;
        audio.src = SILENT_WAV_DATA_URI;
        await audio.play();
        audio.pause();
        audio.currentTime = 0;
        audio.muted = mutedRef.current;
      } catch {
        // Best-effort priming
      }
    }
  };

  const toggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      mutedRef.current = next;
      if (audioRef.current) {
        audioRef.current.muted = next;
      }
      return next;
    });
  };

  const toggleFullscreen = async () => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    const root = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    try {
      if (!doc.fullscreenElement && !doc.webkitFullscreenElement) {
        if (root.requestFullscreen) {
          await root.requestFullscreen();
        } else if (root.webkitRequestFullscreen) {
          await root.webkitRequestFullscreen();
        }
      } else if (doc.exitFullscreen) {
        await doc.exitFullscreen();
      } else if (doc.webkitExitFullscreen) {
        await doc.webkitExitFullscreen();
      }
    } catch {
      // Ignore fullscreen API errors
    }
  };

  const replayCurrent = () => {
    const url = snapshot?.currentGraduate?.audioUrl ?? null;
    if (url) {
      void playGraduateAudio(url);
    }
  };

  return (
    <div
      onClick={() => {
        if (!audioUnlocked || audioNotice) {
          void unlockAudio();
        }
      }}
      className="relative flex min-h-screen w-screen flex-col justify-between overflow-hidden bg-slate-950 text-white select-none"
    >
      {/* Hidden Stage Announcement Audio Element */}
      <audio
        ref={audioRef}
        onEnded={() => setIsPlayingAudio(false)}
        onError={() => setIsPlayingAudio(false)}
        className="hidden"
      />

      {/* Ceremonial Ambient Background Layers */}
      <div className="pointer-events-none fixed inset-0">
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 80% 60% at 50% 0%, rgba(245, 158, 11, 0.16), transparent 65%), radial-gradient(ellipse 70% 70% at 15% 100%, rgba(30, 58, 138, 0.38), transparent 60%), radial-gradient(ellipse 70% 70% at 85% 100%, rgba(15, 23, 42, 0.9), transparent 65%)",
          }}
        />
        {/* Decorative Corner Gold Frames */}
        <div className="absolute top-6 left-6 h-16 w-16 border-t-2 border-l-2 border-amber-400/35" />
        <div className="absolute top-6 right-6 h-16 w-16 border-t-2 border-r-2 border-amber-400/35" />
        <div className="absolute bottom-6 left-6 h-16 w-16 border-b-2 border-l-2 border-amber-400/35" />
        <div className="absolute right-6 bottom-6 h-16 w-16 border-r-2 border-b-2 border-amber-400/35" />
      </div>

      {/* Audio Unlock Banner (only visible until first click) */}
      {(!audioUnlocked || audioNotice) && (
        <div className="fixed top-6 left-1/2 z-40 -translate-x-1/2">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              void unlockAudio();
            }}
            className="inline-flex items-center gap-2.5 rounded-full border border-amber-400/50 bg-slate-900/90 px-5 py-2.5 text-sm font-semibold text-amber-200 shadow-2xl backdrop-blur-md transition hover:bg-amber-500 hover:text-slate-950"
          >
            <Volume2 className="h-4 w-4 animate-pulse" />
            {audioNotice ?? "Click anywhere to enable Stage Audio Announcements"}
          </button>
        </div>
      )}

      {/* Top Ceremonial Header */}
      <header className="relative z-10 flex items-center justify-between px-12 pt-10">
        <div className="flex items-center gap-3.5">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-500/15 text-amber-300">
            <GraduationCap className="h-6 w-6" />
          </div>
          <div>
            <p className="text-sm font-bold uppercase tracking-[0.28em] text-amber-400/95">
              {ceremony?.institutionName ?? "GradScan University"}
            </p>
            <p className="text-xs tracking-[0.18em] text-slate-400 uppercase">
              {ceremony?.ceremonyTitle ?? "2026 Commencement Exercises"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {ceremony?.isPaused && (
            <div className="flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/15 px-3.5 py-1.5 text-xs font-semibold tracking-wider text-amber-300 uppercase">
              <PauseCircle className="h-3.5 w-3.5" />
              <span>Paused</span>
            </div>
          )}
          <div className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1.5 text-xs text-slate-300">
            <Radio
              className={`h-3.5 w-3.5 ${
                connected ? "text-emerald-400 animate-pulse" : "text-rose-400"
              }`}
            />
            <span>{connected ? "LIVE" : "RECONNECTING"}</span>
          </div>
        </div>
      </header>

      {/* Main Stage Presentation Area */}
      <main className="relative z-10 flex flex-1 items-center justify-center px-12 py-8">
        {currentGraduate ? (
          <div
            key={`${currentGraduate.id}-${announcementNonce}`}
            className="animate-stage-enter mx-auto grid w-full max-w-6xl items-center gap-12 lg:grid-cols-[400px_1fr]"
          >
            {/* Graduate Framed Portrait */}
            <div className="relative mx-auto w-72 sm:w-88 lg:w-full">
              <div className="animate-subtle-pulse absolute -inset-3 rounded-[2rem] bg-gradient-to-tr from-amber-500/35 via-yellow-200/15 to-sky-400/20 blur-xl" />
              <div className="relative aspect-[4/5] w-full overflow-hidden rounded-3xl border-2 border-amber-400/60 bg-slate-900 shadow-2xl">
                {currentGraduate.photoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={currentGraduate.photoUrl}
                    alt={currentGraduate.fullName}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-slate-800 to-slate-950">
                    <GraduationCap className="mb-4 h-16 w-16 text-amber-400/50" />
                    <span className="font-serif text-7xl font-bold tracking-widest text-amber-200/90">
                      {currentGraduate.fullName
                        .split(" ")
                        .map((p) => p[0])
                        .slice(0, 2)
                        .join("")}
                    </span>
                  </div>
                )}

                {/* Subtle bottom gradient inside photo frame */}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-slate-950/60 to-transparent" />
              </div>
            </div>

            {/* Graduate Name, Course & Honors */}
            <div className="space-y-6 text-center lg:text-left">
              {currentGraduate.honors && (
                <div className="inline-flex items-center gap-2.5 rounded-full border border-amber-400/50 bg-amber-500/15 px-5 py-2 shadow-lg">
                  <Award className="h-5 w-5 text-amber-300" />
                  <span className="gold-shimmer-text text-base font-bold uppercase tracking-[0.22em] sm:text-lg">
                    {currentGraduate.honors}
                  </span>
                </div>
              )}

              <h1 className="font-serif text-5xl leading-[1.08] font-bold tracking-tight text-white drop-shadow-sm sm:text-6xl xl:text-7xl">
                {currentGraduate.fullName}
              </h1>

              <div className="mx-auto h-1 w-28 rounded-full bg-gradient-to-r from-amber-400 via-yellow-200 to-amber-500 lg:mx-0" />

              <p className="text-2xl font-light tracking-wide text-slate-200 sm:text-3xl xl:text-4xl">
                {currentGraduate.course}
              </p>

              {/* Audio Playing Indicator */}
              {isPlayingAudio && (
                <div className="inline-flex items-center gap-3 rounded-full border border-amber-400/30 bg-white/5 px-4 py-2 text-xs font-semibold uppercase tracking-widest text-amber-300">
                  <span className="flex items-end gap-1 h-4">
                    <span className="h-2 w-1 animate-bounce rounded-full bg-amber-400" />
                    <span
                      className="h-4 w-1 animate-bounce rounded-full bg-amber-300"
                      style={{ animationDelay: "120ms" }}
                    />
                    <span
                      className="h-3 w-1 animate-bounce rounded-full bg-amber-400"
                      style={{ animationDelay: "240ms" }}
                    />
                  </span>
                  Announcing Graduate
                </div>
              )}
            </div>
          </div>
        ) : (
          /* Standby / Intermission Screen */
          <div className="animate-stage-enter mx-auto max-w-4xl text-center">
            <div className="mx-auto mb-8 flex h-24 w-24 items-center justify-center rounded-3xl border border-amber-400/40 bg-amber-500/10 text-amber-300 shadow-2xl">
              <GraduationCap className="h-12 w-12" />
            </div>

            <p className="text-lg font-semibold uppercase tracking-[0.35em] text-amber-400 sm:text-xl">
              {ceremony?.institutionName ?? "GradScan University"}
            </p>

            <h1 className="mt-4 font-serif text-5xl font-bold tracking-tight text-white sm:text-6xl lg:text-7xl">
              {ceremony?.ceremonyTitle ?? "2026 Commencement Exercises"}
            </h1>

            <div className="mx-auto my-8 h-1 w-36 rounded-full bg-gradient-to-r from-transparent via-amber-400 to-transparent" />

            <p className="text-lg font-light tracking-widest text-slate-300 uppercase">
              {ceremony?.isPaused
                ? "Ceremony Intermission — Resuming Shortly"
                : `Congratulations, Class of ${new Date().getFullYear()}`}
            </p>
          </div>
        )}
      </main>

      {/* Footer + Auto-Dimmed Projector Controls */}
      <footer className="relative z-10 flex items-center justify-between px-12 pb-8">
        <div className="text-xs tracking-widest text-slate-500 uppercase">
          {snapshot && snapshot.stats.completed > 0
            ? `${snapshot.stats.completed} of ${snapshot.stats.total} Graduates Honored`
            : "GradScan Live Ceremony Display"}
        </div>

        {/* Hover-revealed Stage Controls */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="flex items-center gap-2 rounded-2xl border border-white/10 bg-slate-900/70 p-1.5 opacity-45 backdrop-blur-md transition-opacity duration-300 focus-within:opacity-100 hover:opacity-100"
        >
          {currentGraduate?.audioUrl && (
            <button
              type="button"
              onClick={replayCurrent}
              className="rounded-xl p-2 text-slate-300 hover:bg-white/10 hover:text-amber-300"
              title="Replay announcement audio"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={toggleMute}
            className="rounded-xl p-2 text-slate-300 hover:bg-white/10 hover:text-white"
            title={muted ? "Unmute stage audio" : "Mute stage audio"}
          >
            {muted ? (
              <VolumeX className="h-4 w-4 text-rose-400" />
            ) : (
              <Volume2 className="h-4 w-4" />
            )}
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            className="rounded-xl p-2 text-slate-300 hover:bg-white/10 hover:text-white"
            title={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
          >
            {isFullscreen ? (
              <Minimize2 className="h-4 w-4" />
            ) : (
              <Maximize2 className="h-4 w-4" />
            )}
          </button>
          <Link
            href="/admin"
            className="rounded-xl p-2 text-slate-300 hover:bg-white/10 hover:text-white"
            title="Open Admin Console"
          >
            <Settings className="h-4 w-4" />
          </Link>
        </div>
      </footer>
    </div>
  );
}
