"use client";

import { useEffect, useRef, useState } from "react";
import { ImagePlus, Loader2, Trash2, X } from "lucide-react";
import type { CeremonySnapshot, GraduateDTO } from "@/types/ceremony";
import { AudioRecorderInput } from "./AudioRecorderInput";

const HONORS_PRESETS = [
  "Summa Cum Laude",
  "Magna Cum Laude",
  "Cum Laude",
  "With Highest Distinction",
  "With Distinction",
];

interface GraduateFormModalProps {
  graduate: GraduateDTO | null;
  onClose: () => void;
  onSaved: (snapshot?: CeremonySnapshot) => void;
}

export function GraduateFormModal({
  graduate,
  onClose,
  onSaved,
}: GraduateFormModalProps) {
  const isEditing = Boolean(graduate);

  const [fullName, setFullName] = useState(graduate?.fullName ?? "");
  const [course, setCourse] = useState(graduate?.course ?? "");
  const [honors, setHonors] = useState(graduate?.honors ?? "");
  const [qrCode, setQrCode] = useState(graduate?.qrCode ?? "");

  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(
    graduate?.photoUrl ?? null
  );
  const [removePhoto, setRemovePhoto] = useState(false);

  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [removeAudio, setRemoveAudio] = useState(false);
  const [audioRecording, setAudioRecording] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const photoObjectUrlRef = useRef<string | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting && !audioRecording) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      if (photoObjectUrlRef.current) {
        URL.revokeObjectURL(photoObjectUrlRef.current);
      }
    };
  }, [onClose, submitting, audioRecording]);

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (photoObjectUrlRef.current) {
      URL.revokeObjectURL(photoObjectUrlRef.current);
    }
    const url = URL.createObjectURL(file);
    photoObjectUrlRef.current = url;
    setPhotoFile(file);
    setPhotoPreview(url);
    setRemovePhoto(false);
  };

  const handleClearPhoto = () => {
    if (photoObjectUrlRef.current) {
      URL.revokeObjectURL(photoObjectUrlRef.current);
      photoObjectUrlRef.current = null;
    }
    setPhotoFile(null);
    setPhotoPreview(null);
    setRemovePhoto(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (audioRecording) {
      setError("Please stop the voice recording before saving.");
      return;
    }

    if (!fullName.trim() || !course.trim()) {
      setError("Full name and course/degree are required.");
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append("fullName", fullName.trim());
      formData.append("course", course.trim());
      formData.append("honors", honors.trim());
      if (qrCode.trim()) {
        formData.append("qrCode", qrCode.trim().toUpperCase());
      }
      if (photoFile) {
        formData.append("photo", photoFile);
      } else if (removePhoto) {
        formData.append("removePhoto", "true");
      }

      if (audioFile) {
        formData.append("audio", audioFile);
      } else if (removeAudio) {
        formData.append("removeAudio", "true");
      }

      const url = isEditing
        ? `/api/graduates/${graduate!.id}`
        : "/api/graduates";
      const method = isEditing ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        body: formData,
      });

      const data = (await res.json()) as {
        error?: string;
        snapshot?: CeremonySnapshot;
      };
      if (!res.ok) {
        setError(data.error || "Failed to save graduate.");
        setSubmitting(false);
        return;
      }

      onSaved(data.snapshot);
      onClose();
    } catch {
      setError("Network error while saving graduate.");
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl ring-1 ring-slate-200">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {isEditing ? "Edit Graduate" : "Add New Graduate"}
            </h2>
            <p className="text-xs text-slate-500">
              Configure display details, portrait photo, and voice announcement.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-6">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              {error}
            </div>
          )}

          {/* Photo + Core Fields */}
          <div className="grid gap-5 sm:grid-cols-[150px_1fr]">
            <div className="flex flex-col items-center gap-2">
              <div className="relative h-44 w-36 overflow-hidden rounded-xl border-2 border-dashed border-slate-300 bg-slate-100">
                {photoPreview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={photoPreview}
                    alt="Portrait preview"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full flex-col items-center justify-center p-3 text-center text-slate-400">
                    <ImagePlus className="mb-1.5 h-7 w-7" />
                    <span className="text-[11px] font-medium">
                      Portrait Photo
                    </span>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <label className="cursor-pointer rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50">
                  {photoPreview ? "Change" : "Upload"}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoSelect}
                    className="hidden"
                  />
                </label>
                {photoPreview && (
                  <button
                    type="button"
                    onClick={handleClearPhoto}
                    className="rounded-lg border border-rose-200 bg-rose-50 p-1 text-rose-600 hover:bg-rose-100"
                    title="Remove photo"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g., Elena Marie Reyes"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                  Course / Degree *
                </label>
                <input
                  type="text"
                  required
                  value={course}
                  onChange={(e) => setCourse(e.target.value)}
                  placeholder="e.g., Bachelor of Science in Computer Science"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
                  QR Code ID{" "}
                  <span className="font-normal normal-case text-slate-400">
                    (leave blank to auto-generate)
                  </span>
                </label>
                <input
                  type="text"
                  value={qrCode}
                  onChange={(e) => setQrCode(e.target.value)}
                  placeholder="e.g., GRAD-2026-004"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 font-mono text-sm uppercase text-slate-900 outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20"
                />
              </div>
            </div>
          </div>

          {/* Honors */}
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-600">
              Academic Honors{" "}
              <span className="font-normal normal-case text-slate-400">
                (optional)
              </span>
            </label>
            <input
              type="text"
              value={honors}
              onChange={(e) => setHonors(e.target.value)}
              placeholder="e.g., Summa Cum Laude"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {HONORS_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setHonors(preset)}
                  className={`rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                    honors === preset
                      ? "border-amber-500 bg-amber-50 text-amber-800"
                      : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {preset}
                </button>
              ))}
              {honors && (
                <button
                  type="button"
                  onClick={() => setHonors("")}
                  className="rounded-full border border-slate-200 px-2.5 py-1 text-xs text-slate-500 hover:bg-slate-100"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {/* Audio Upload or Browser Recording */}
          <AudioRecorderInput
            existingAudioUrl={graduate?.audioUrl}
            onAudioChange={(file, shouldRemove) => {
              setAudioFile(file);
              setRemoveAudio(shouldRemove);
            }}
            onRecordingChange={setAudioRecording}
          />

          {/* Footer Buttons */}
          <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || audioRecording}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {audioRecording
                ? "Stop Recording to Save"
                : isEditing
                  ? "Save Changes"
                  : "Add Graduate"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
