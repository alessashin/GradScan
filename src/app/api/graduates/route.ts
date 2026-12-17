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
    const formData = await request.formData();

    const fullName = String(formData.get("fullName") ?? "").trim();
    const course = String(formData.get("course") ?? "").trim();
    const honorsRaw = String(formData.get("honors") ?? "").trim();
    const honors = honorsRaw.length > 0 ? honorsRaw : null;
    const qrCodeInput = String(formData.get("qrCode") ?? "").trim();
    const qrCode = qrCodeInput.length > 0 ? qrCodeInput.toUpperCase() : generateQrCode();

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

    let photoUrl: string | null = null;
    const photoFile = formData.get("photo");
    if (photoFile instanceof File && photoFile.size > 0) {
      photoUrl = await saveUploadedFile(photoFile, "photos");
    }

    let audioUrl: string | null = null;
    const audioFile = formData.get("audio");
    if (audioFile instanceof File && audioFile.size > 0) {
      audioUrl = await saveUploadedFile(audioFile, "audio");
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

    await syncAndBroadcast();

    return NextResponse.json(
      { graduate: toGraduateDTO(created) },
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
