"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, Square, Trash2, Upload, Volume2 } from "lucide-react";

interface AudioRecorderInputProps {
  existingAudioUrl?: string | null;
  onAudioChange: (file: File | null, removeExisting: boolean) => void;
  onRecordingChange?: (recording: boolean) => void;
}

export function AudioRecorderInput({
  existingAudioUrl,
  onAudioChange,
  onRecordingChange,
}: AudioRecorderInputProps) {
  const [recording, setRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [previewUrl, setPreviewUrl] = useState<string | null>(
    existingAudioUrl ?? null
  );
  const [fileName, setFileName] = useState<string | null>(
    existingAudioUrl ? "Current audio announcement" : null
  );
  const [error, setError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== "inactive"
      ) {
        mediaRecorderRef.current.stop();
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, []);

  const replaceObjectUrl = (blobOrFile: Blob) => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
    }
    const url = URL.createObjectURL(blobOrFile);
    objectUrlRef.current = url;
    setPreviewUrl(url);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    replaceObjectUrl(file);
    setFileName(file.name);
    onAudioChange(file, false);
  };

  const startRecording = async () => {
    setError(null);
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setError(
        "Microphone recording is unavailable in this browser context. Use localhost or HTTPS, or upload an audio file."
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const candidates = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/ogg;codecs=opus",
        "audio/mp4",
      ];
      const mimeType =
        candidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? "";

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        if (timerRef.current) {
          clearInterval(timerRef.current);
          timerRef.current = null;
        }
        const finalMime = recorder.mimeType || mimeType || "audio/webm";
        const ext = finalMime.includes("ogg")
          ? "ogg"
          : finalMime.includes("mp4")
            ? "m4a"
            : "webm";

        const blob = new Blob(chunksRef.current, { type: finalMime });
        if (blob.size === 0) {
          setError("No audio was captured. Please try recording again.");
          setRecording(false);
          onRecordingChange?.(false);
          return;
        }

        const recordedFile = new File([blob], `announcement-${Date.now()}.${ext}`, {
          type: finalMime,
        });
        replaceObjectUrl(recordedFile);
        setFileName(`Recorded announcement (.${ext})`);
        onAudioChange(recordedFile, false);
        setRecording(false);
        onRecordingChange?.(false);
      };

      recorder.start();
      setElapsedSec(0);
      setRecording(true);
      onRecordingChange?.(true);
      timerRef.current = setInterval(() => {
        setElapsedSec((prev) => prev + 1);
      }, 1000);
    } catch (err) {
      console.error("Microphone error:", err);
      setRecording(false);
      onRecordingChange?.(false);
      setError(
        "Could not access microphone. Please allow microphone permissions or upload an audio file."
      );
    }
  };

  const stopRecording = () => {
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.stop();
    }
  };

  const clearAudio = () => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    setPreviewUrl(null);
    setFileName(null);
    setError(null);
    onAudioChange(null, true);
  };

  const formatTimer = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
  };

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-medium text-slate-800">
          <Volume2 className="h-4 w-4 text-amber-600" />
          Name Announcement Audio
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-xs transition hover:bg-slate-100">
            <Upload className="h-3.5 w-3.5" />
            Upload Audio
            <input
              type="file"
              accept="audio/*"
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>

          {!recording ? (
            <button
              type="button"
              onClick={startRecording}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-rose-700"
            >
              <Mic className="h-3.5 w-3.5" />
              Record Voice
            </button>
          ) : (
            <button
              type="button"
              onClick={stopRecording}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-slate-800"
            >
              <Square className="h-3 w-3 fill-rose-400 text-rose-400" />
              Stop ({formatTimer(elapsedSec)})
            </button>
          )}
        </div>
      </div>

      {recording && (
        <div className="flex items-center gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
          <span className="h-2.5 w-2.5 animate-ping rounded-full bg-rose-500" />
          Recording announcement... Speak clearly into your microphone (
          {formatTimer(elapsedSec)})
        </div>
      )}

      {error && (
        <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
          {error}
        </p>
      )}

      {previewUrl ? (
        <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-3">
          <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
            <span className="truncate font-medium">{fileName}</span>
            <button
              type="button"
              onClick={clearAudio}
              className="inline-flex items-center gap-1 text-rose-600 hover:text-rose-700"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Remove
            </button>
          </div>
          <audio controls src={previewUrl} className="h-9 w-full" />
        </div>
      ) : (
        <p className="text-xs text-slate-500">
          Upload an MP3/WAV/OGG/M4A file or click <strong>Record Voice</strong>{" "}
          to capture the graduate&apos;s name announcement directly in your
          browser.
        </p>
      )}
    </div>
  );
}
