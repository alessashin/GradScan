"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Award,
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  GraduationCap,
  ImageUp,
  Keyboard,
  QrCode,
  Radio,
  RefreshCw,
  Send,
  X,
  XCircle,
} from "lucide-react";
import type { Html5Qrcode } from "html5-qrcode";
import { useCeremonySocket } from "@/hooks/useCeremonySocket";
import type { ScanResponse } from "@/types/ceremony";

const SCANNER_ELEMENT_ID = "gradscan-qr-reader";

function playBeep(kind: "success" | "warning" | "error") {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    const now = ctx.currentTime;
    if (kind === "success") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(784, now);
      osc.frequency.setValueAtTime(1046.5, now + 0.09);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.start(now);
      osc.stop(now + 0.25);
    } else if (kind === "warning") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.setValueAtTime(370, now + 0.12);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.start(now);
      osc.stop(now + 0.28);
    } else {
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(220, now);
      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.start(now);
      osc.stop(now + 0.25);
    }
  } catch {
    // Ignore audio context errors on restricted devices
  }
}

export default function ScanPage() {
  const { snapshot, connected, submitScan } = useCeremonySocket();

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<"environment" | "user">(
    "environment"
  );

  const [manualCode, setManualCode] = useState("");
  const [processing, setProcessing] = useState(false);
  const [lastResult, setLastResult] = useState<
    (ScanResponse & { timestamp: string }) | null
  >(null);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const cooldownRef = useRef<{ code: string; until: number }>({
    code: "",
    until: 0,
  });
  const processingRef = useRef(false);

  const handleDecodedCode = useCallback(
    async (rawCode: string, bypassCooldown = false): Promise<ScanResponse | null> => {
      const code = rawCode.trim();
      if (!code) return null;

      const now = Date.now();
      if (
        !bypassCooldown &&
        cooldownRef.current.code === code &&
        now < cooldownRef.current.until
      ) {
        return null;
      }

      if (processingRef.current) return null;
      processingRef.current = true;
      setProcessing(true);
      cooldownRef.current = { code, until: now + 3500 };

      try {
        const res = await submitScan(code);
        setLastResult({
          ...res,
          timestamp: new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          }),
        });

        if (res.ok) {
          playBeep("success");
          navigator.vibrate?.(80);
        } else if (res.code.startsWith("DUPLICATE_")) {
          playBeep("warning");
          navigator.vibrate?.([70, 50, 70]);
        } else {
          playBeep("error");
          navigator.vibrate?.(200);
        }
        return res;
      } finally {
        processingRef.current = false;
        setProcessing(false);
      }
    },
    [submitScan]
  );

  const stopCamera = useCallback(async () => {
    const instance = scannerRef.current;
    if (!instance) return;
    scannerRef.current = null;
    try {
      if (instance.isScanning) {
        await instance.stop();
      }
      instance.clear();
    } catch {
      // Ignore cleanup errors
    } finally {
      setCameraActive(false);
    }
  }, []);

  const startCamera = useCallback(
    async (mode: "environment" | "user" = facingMode) => {
      setCameraError(null);
      setCameraStarting(true);

      try {
        await stopCamera();
        const { Html5Qrcode } = await import("html5-qrcode");
        const html5QrCode = new Html5Qrcode(SCANNER_ELEMENT_ID, {
          verbose: false,
        });
        scannerRef.current = html5QrCode;

        const scanConfig = {
          fps: 10,
          qrbox: { width: 240, height: 240 },
          aspectRatio: 1.0,
        };
        const onSuccess = (decodedText: string) => {
          void handleDecodedCode(decodedText, false);
        };
        const onMiss = () => {
          // Per-frame scan miss is normal; ignore
        };

        try {
          await html5QrCode.start({ facingMode: mode }, scanConfig, onSuccess, onMiss);
        } catch (facingErr) {
          // Fallback to first available camera (e.g. laptops/desktops without rear camera)
          const cameras = await Html5Qrcode.getCameras().catch(() => []);
          if (cameras.length > 0) {
            await html5QrCode.start(cameras[0].id, scanConfig, onSuccess, onMiss);
          } else {
            throw facingErr;
          }
        }

        setCameraActive(true);
      } catch (err) {
        console.error("Camera start failed:", err);
        await stopCamera();
        setCameraError(
          "Unable to open camera. Ensure camera permissions are granted and you are using localhost or HTTPS. You can also upload a QR image or enter a code below."
        );
      } finally {
        setCameraStarting(false);
      }
    },
    [facingMode, handleDecodedCode, stopCamera]
  );

  const switchCamera = async () => {
    if (cameraStarting) return;
    const nextMode = facingMode === "environment" ? "user" : "environment";
    setFacingMode(nextMode);
    if (cameraActive) {
      await startCamera(nextMode);
    }
  };

  const handleScanImageFile = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setCameraError(null);
    setProcessing(true);
    let html5QrCode: Html5Qrcode | null = null;
    try {
      await stopCamera();
      const { Html5Qrcode } = await import("html5-qrcode");
      html5QrCode = new Html5Qrcode(SCANNER_ELEMENT_ID, {
        verbose: false,
      });
      const decoded = await html5QrCode.scanFile(file, false);
      html5QrCode.clear();
      html5QrCode = null;
      setProcessing(false);
      await handleDecodedCode(decoded, true);
    } catch {
      if (html5QrCode) {
        try {
          html5QrCode.clear();
        } catch {
          // Ignore cleanup errors
        }
      }
      setProcessing(false);
      setLastResult({
        ok: false,
        code: "INVALID_INPUT",
        message: "Could not read a valid QR code from that image.",
        timestamp: new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }),
      });
      playBeep("error");
    }
  };

  useEffect(() => {
    return () => {
      void stopCamera();
    };
  }, [stopCamera]);

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    const res = await handleDecodedCode(manualCode, true);
    if (res && (res.ok || res.code.startsWith("DUPLICATE_"))) {
      setManualCode("");
    }
  };

  const queue = snapshot?.queue ?? [];

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      {/* Compact Mobile Header */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-slate-950/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-xl items-center justify-between px-4 py-3">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400 ring-1 ring-emerald-400/30">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-sm font-bold leading-tight">
                GradScan Usher
              </h1>
              <p className="text-[11px] text-slate-400">
                Mobile QR Check-In
              </p>
            </div>
          </Link>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-medium">
              <Radio
                className={`h-3 w-3 ${
                  connected ? "text-emerald-400 animate-pulse" : "text-rose-400"
                }`}
              />
              {connected ? "Connected" : "Offline"}
            </span>
            <Link
              href="/admin"
              className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-white/10"
            >
              Admin
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-xl space-y-5 px-4 py-5 pb-12">
        {/* Camera Scanner Box */}
        <section className="overflow-hidden rounded-3xl border border-white/10 bg-slate-900 shadow-xl">
          <div className="relative bg-black">
            <div
              id={SCANNER_ELEMENT_ID}
              className="min-h-[290px] w-full overflow-hidden"
            />

            {!cameraActive && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900/95 p-6 text-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-400/30">
                  <QrCode className="h-8 w-8" />
                </div>
                <h2 className="mt-4 text-base font-bold">
                  Ready to Scan Graduate Passes
                </h2>
                <p className="mt-1 max-w-xs text-xs text-slate-400">
                  Start the camera to scan QR badges and send graduates directly
                  to the live On Deck queue.
                </p>
                <button
                  type="button"
                  disabled={cameraStarting}
                  onClick={() => startCamera(facingMode)}
                  className="mt-5 inline-flex items-center gap-2 rounded-2xl bg-emerald-500 px-6 py-3 text-sm font-bold text-slate-950 shadow-lg transition hover:bg-emerald-400 disabled:opacity-60"
                >
                  <Camera className="h-4 w-4" />
                  {cameraStarting ? "Opening Camera..." : "Start Camera Scanner"}
                </button>
              </div>
            )}

            {processing && (
              <div className="absolute inset-x-0 bottom-3 flex justify-center">
                <span className="rounded-full bg-slate-950/85 px-4 py-1.5 text-xs font-semibold text-amber-300 ring-1 ring-amber-400/40">
                  Verifying graduate...
                </span>
              </div>
            )}
          </div>

          {/* Scanner Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-slate-900/90 px-4 py-3">
            <div className="flex items-center gap-2">
              {cameraActive ? (
                <>
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500/20 px-3 py-1.5 text-xs font-semibold text-rose-300 ring-1 ring-rose-400/30 hover:bg-rose-500/30"
                  >
                    <CameraOff className="h-3.5 w-3.5" />
                    Stop
                  </button>
                  <button
                    type="button"
                    disabled={cameraStarting}
                    onClick={switchCamera}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/15 disabled:opacity-50"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Flip Camera
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={cameraStarting}
                  onClick={() => startCamera(facingMode)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/20 px-3 py-1.5 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-400/30 hover:bg-emerald-500/30"
                >
                  <Camera className="h-3.5 w-3.5" />
                  Start Camera
                </button>
              )}
            </div>

            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10">
              <ImageUp className="h-3.5 w-3.5" />
              Scan Image
              <input
                type="file"
                accept="image/*"
                onChange={handleScanImageFile}
                className="hidden"
              />
            </label>
          </div>

          {cameraError && (
            <div className="border-t border-amber-500/20 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
              {cameraError}
            </div>
          )}
        </section>

        {/* Latest Scan Result Feedback */}
        {lastResult && (
          <section
            className={`rounded-2xl border p-4 shadow-lg transition-all ${
              lastResult.ok
                ? "border-emerald-400/40 bg-emerald-500/15"
                : lastResult.code.startsWith("DUPLICATE_")
                  ? "border-amber-400/40 bg-amber-500/15"
                  : "border-rose-400/40 bg-rose-500/15"
            }`}
          >
            <div className="flex items-start gap-3">
              {lastResult.ok ? (
                <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-400" />
              ) : lastResult.code.startsWith("DUPLICATE_") ? (
                <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-amber-400" />
              ) : (
                <XCircle className="mt-0.5 h-6 w-6 shrink-0 text-rose-400" />
              )}

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold uppercase tracking-wider">
                    {lastResult.ok
                      ? "Added to On Deck Queue"
                      : lastResult.code.startsWith("DUPLICATE_")
                        ? "Duplicate Scan Blocked"
                        : "Scan Rejected"}
                  </p>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] opacity-70">
                      {lastResult.timestamp}
                    </span>
                    <button
                      type="button"
                      onClick={() => setLastResult(null)}
                      className="rounded p-0.5 opacity-70 hover:bg-white/10 hover:opacity-100"
                      title="Dismiss"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <p className="mt-1 text-sm font-medium text-white">
                  {lastResult.message}
                </p>

                {lastResult.graduate && (
                  <div className="mt-3 flex items-center gap-3 rounded-xl bg-black/30 p-2.5">
                    <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-slate-800">
                      {lastResult.graduate.photoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={lastResult.graduate.photoUrl}
                          alt={lastResult.graduate.fullName}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center font-serif text-sm font-bold text-amber-300">
                          {lastResult.graduate.fullName[0]}
                        </div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-white">
                        {lastResult.graduate.fullName}
                      </p>
                      <p className="truncate text-xs text-slate-300">
                        {lastResult.graduate.course}
                      </p>
                      {lastResult.graduate.honors && (
                        <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-amber-300">
                          <Award className="h-3 w-3" />
                          {lastResult.graduate.honors}
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {/* Manual QR Code Entry Fallback */}
        <section className="rounded-2xl border border-white/10 bg-slate-900 p-4">
          <div className="mb-2.5 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            <Keyboard className="h-4 w-4 text-sky-400" />
            Manual Code Lookup
          </div>
          <form onSubmit={handleManualSubmit} className="flex gap-2">
            <input
              type="text"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="e.g., GRAD-2026-001"
              className="flex-1 rounded-xl border border-white/15 bg-slate-950 px-3.5 py-2.5 font-mono text-sm uppercase text-white placeholder:text-slate-500 outline-none focus:border-emerald-400"
            />
            <button
              type="submit"
              disabled={processing || !manualCode.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-40"
            >
              <Send className="h-4 w-4" />
              Queue
            </button>
          </form>
        </section>

        {/* Live On Deck Queue */}
        <section className="rounded-2xl border border-white/10 bg-slate-900 p-4">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-amber-400" />
              <h2 className="text-sm font-bold">Live &ldquo;On Deck&rdquo; Queue</h2>
            </div>
            <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 text-xs font-bold text-amber-300">
              {queue.length} waiting
            </span>
          </div>

          {snapshot?.currentGraduate && (
            <div className="mt-3 rounded-xl border border-indigo-400/30 bg-indigo-500/15 px-3 py-2.5">
              <p className="text-[10px] font-bold uppercase tracking-widest text-indigo-300">
                Currently On Stage
              </p>
              <p className="mt-0.5 text-sm font-bold text-white">
                {snapshot.currentGraduate.fullName}
              </p>
            </div>
          )}

          {queue.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">
              No graduates currently waiting on deck.
            </p>
          ) : (
            <ol className="mt-3 space-y-2">
              {queue.map((grad, idx) => (
                <li
                  key={grad.id}
                  className="flex items-center gap-3 rounded-xl border border-white/5 bg-white/[0.04] px-3 py-2.5"
                >
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                      idx === 0
                        ? "bg-amber-400 text-slate-950"
                        : "bg-white/10 text-slate-300"
                    }`}
                  >
                    {idx + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-white">
                      {grad.fullName}
                    </p>
                    <p className="truncate text-xs text-slate-400">
                      {grad.course}
                    </p>
                  </div>
                  <span className="font-mono text-[11px] text-slate-500">
                    {grad.qrCode}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </main>
    </div>
  );
}
