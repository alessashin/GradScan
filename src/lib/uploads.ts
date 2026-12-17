import crypto from "crypto";
import fs from "fs/promises";
import path from "path";

export type UploadKind = "photos" | "audio";

const UPLOADS_ROOT = path.join(process.cwd(), "uploads");

const ALLOWED_EXTENSIONS: Record<UploadKind, Set<string>> = {
  photos: new Set([".jpg", ".jpeg", ".png", ".webp", ".gif", ".svg"]),
  audio: new Set([".mp3", ".wav", ".ogg", ".webm", ".m4a", ".aac", ".mp4"]),
};

const MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "image/svg+xml": ".svg",
  "audio/mpeg": ".mp3",
  "audio/mp3": ".mp3",
  "audio/wav": ".wav",
  "audio/x-wav": ".wav",
  "audio/wave": ".wav",
  "audio/ogg": ".ogg",
  "audio/webm": ".webm",
  "audio/mp4": ".m4a",
  "audio/x-m4a": ".m4a",
  "audio/aac": ".aac",
  "video/webm": ".webm",
};

const MAX_SIZE_BYTES: Record<UploadKind, number> = {
  photos: 10 * 1024 * 1024, // 10 MB
  audio: 20 * 1024 * 1024, // 20 MB
};

export async function saveUploadedFile(
  file: File,
  kind: UploadKind
): Promise<string> {
  if (file.size === 0) {
    throw new Error("Uploaded file is empty.");
  }
  if (file.size > MAX_SIZE_BYTES[kind]) {
    throw new Error(
      `File exceeds maximum allowed size (${MAX_SIZE_BYTES[kind] / (1024 * 1024)} MB).`
    );
  }

  const origExt = path.extname(file.name || "").toLowerCase();
  const baseMime = (file.type || "").split(";")[0].trim().toLowerCase();
  const inferredExt = MIME_TO_EXT[baseMime] || origExt;

  if (!inferredExt || !ALLOWED_EXTENSIONS[kind].has(inferredExt)) {
    throw new Error(
      `Unsupported ${kind === "photos" ? "image" : "audio"} format (${file.type || origExt || "unknown"}).`
    );
  }

  const targetDir = path.join(UPLOADS_ROOT, kind);
  await fs.mkdir(targetDir, { recursive: true });

  const fileName = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}${inferredExt}`;
  const fullPath = path.join(targetDir, fileName);

  const arrayBuffer = await file.arrayBuffer();
  await fs.writeFile(fullPath, Buffer.from(arrayBuffer));

  return `/api/uploads/${kind}/${fileName}`;
}

export async function deleteLocalUpload(urlPath: string | null | undefined): Promise<void> {
  if (!urlPath || !urlPath.startsWith("/api/uploads/")) return;
  const rel = urlPath.replace(/^\/api\/uploads\//, "");
  const segments = rel.split("/").filter(Boolean);
  if (segments.length !== 2) return;
  const [kind, fileName] = segments;
  if (kind !== "photos" && kind !== "audio") return;
  if (fileName.includes("..") || fileName.includes("/") || fileName.includes("\\")) {
    return;
  }

  const fullPath = path.join(UPLOADS_ROOT, kind, fileName);
  try {
    await fs.unlink(fullPath);
  } catch {
    // Ignore missing file errors
  }
}

export function getMimeTypeForFilename(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  switch (ext) {
    case ".jpg":
    case ".jpeg":
      return "image/jpeg";
    case ".png":
      return "image/png";
    case ".webp":
      return "image/webp";
    case ".gif":
      return "image/gif";
    case ".svg":
      return "image/svg+xml";
    case ".mp3":
      return "audio/mpeg";
    case ".wav":
      return "audio/wav";
    case ".ogg":
      return "audio/ogg";
    case ".webm":
      return "audio/webm";
    case ".m4a":
    case ".mp4":
      return "audio/mp4";
    case ".aac":
      return "audio/aac";
    default:
      return "application/octet-stream";
  }
}
