import fs from "fs/promises";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { getMimeTypeForFilename } from "@/lib/uploads";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ path: string[] }>;
};

const UPLOADS_ROOT = path.join(process.cwd(), "uploads");

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { path: segments } = await context.params;
    if (!segments || segments.length !== 2) {
      return NextResponse.json({ error: "Invalid file path." }, { status: 400 });
    }

    const [folder, filename] = segments;
    if (folder !== "photos" && folder !== "audio") {
      return NextResponse.json({ error: "Forbidden folder." }, { status: 403 });
    }

    if (
      filename.includes("..") ||
      filename.includes("/") ||
      filename.includes("\\")
    ) {
      return NextResponse.json({ error: "Invalid filename." }, { status: 400 });
    }

    const fullPath = path.join(UPLOADS_ROOT, folder, filename);
    let stat;
    try {
      stat = await fs.stat(fullPath);
    } catch {
      return NextResponse.json({ error: "File not found." }, { status: 404 });
    }

    const contentType = getMimeTypeForFilename(filename);
    const fileSize = stat.size;
    const rangeHeader = request.headers.get("range");

    if (rangeHeader) {
      const match = /bytes=(\d+)-(\d*)/.exec(rangeHeader);
      if (match) {
        const start = parseInt(match[1], 10);
        const end = match[2] ? parseInt(match[2], 10) : fileSize - 1;
        if (start >= fileSize || end >= fileSize || start > end) {
          return new NextResponse(null, {
            status: 416,
            headers: { "Content-Range": `bytes */${fileSize}` },
          });
        }

        const handle = await fs.open(fullPath, "r");
        try {
          const chunkSize = end - start + 1;
          const buffer = Buffer.alloc(chunkSize);
          await handle.read(buffer, 0, chunkSize, start);
          return new NextResponse(buffer, {
            status: 206,
            headers: {
              "Content-Range": `bytes ${start}-${end}/${fileSize}`,
              "Accept-Ranges": "bytes",
              "Content-Length": String(chunkSize),
              "Content-Type": contentType,
              "Cache-Control": "public, max-age=3600",
            },
          });
        } finally {
          await handle.close();
        }
      }
    }

    const fileBuffer = await fs.readFile(fullPath);
    return new NextResponse(fileBuffer, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Length": String(fileSize),
        "Accept-Ranges": "bytes",
        "Cache-Control": "public, max-age=3600",
      },
    });
  } catch (err) {
    console.error("GET /api/uploads error:", err);
    return NextResponse.json({ error: "Failed to read file." }, { status: 500 });
  }
}
