import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { syncAndBroadcast, toGraduateDTO } from "@/lib/ceremony-service";
import { saveUploadedFile } from "@/lib/uploads";

export const dynamic = "force-dynamic";

function generateQrCode(): string {
  const year = new Date().getFullYear();
  const suffix = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `GRAD-${year}-${suffix}`;
}

export async function GET() {
  try {
    const graduates = await prisma.graduate.findMany({
      orderBy: [{ createdAt: "asc" }],
    });
    return NextResponse.json({
      graduates: graduates.map(toGraduateDTO),
    });
  } catch (err) {
    console.error("GET /api/graduates error:", err);
    return NextResponse.json(
      { error: "Failed to fetch graduates." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const contentType = request.headers.get("content-type") ?? "";
    let fullName = "";
    let course = "";
    let honors: string | null = null;
    let qrCodeInput = "";
    let photoUrl: string | null = null;
    let audioUrl: string | null = null;

    if (contentType.includes("application/json")) {
      const body = (await request.json()) as {
        fullName?: string;
        course?: string;
        honors?: string | null;
        qrCode?: string;
      };
      fullName = String(body.fullName ?? "").trim();
      course = String(body.course ?? "").trim();
      const honorsRaw = String(body.honors ?? "").trim();
      honors = honorsRaw.length > 0 ? honorsRaw : null;
      qrCodeInput = String(body.qrCode ?? "").trim();
    } else {
      const formData = await request.formData();

      fullName = String(formData.get("fullName") ?? "").trim();
      course = String(formData.get("course") ?? "").trim();
      const honorsRaw = String(formData.get("honors") ?? "").trim();
      honors = honorsRaw.length > 0 ? honorsRaw : null;
      qrCodeInput = String(formData.get("qrCode") ?? "").trim();

      const photoFile = formData.get("photo");
      if (photoFile instanceof File && photoFile.size > 0) {
        photoUrl = await saveUploadedFile(photoFile, "photos");
      }

      const audioFile = formData.get("audio");
      if (audioFile instanceof File && audioFile.size > 0) {
        audioUrl = await saveUploadedFile(audioFile, "audio");
      }
    }

    const qrCode =
      qrCodeInput.length > 0 ? qrCodeInput.toUpperCase() : generateQrCode();

    if (!fullName || !course) {
      return NextResponse.json(
        { error: "Full name and course are required." },
        { status: 400 }
      );
    }

    const existing = await prisma.graduate.findUnique({ where: { qrCode } });
    if (existing) {
      return NextResponse.json(
        { error: `QR code "${qrCode}" is already assigned to ${existing.fullName}.` },
        { status: 409 }
      );
    }

    const created = await prisma.graduate.create({
      data: {
        qrCode,
        fullName,
        course,
        honors,
        photoUrl,
        audioUrl,
        status: "REGISTERED",
      },
    });

    const snapshot = await syncAndBroadcast();

    return NextResponse.json(
      { graduate: toGraduateDTO(created), snapshot },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/graduates error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create graduate." },
      { status: 400 }
    );
  }
}
