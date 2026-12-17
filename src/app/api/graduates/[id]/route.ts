import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { syncAndBroadcast, toGraduateDTO } from "@/lib/ceremony-service";
import { deleteLocalUpload, saveUploadedFile } from "@/lib/uploads";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const graduate = await prisma.graduate.findUnique({ where: { id } });
    if (!graduate) {
      return NextResponse.json(
        { error: "Graduate not found." },
        { status: 404 }
      );
    }
    return NextResponse.json({ graduate: toGraduateDTO(graduate) });
  } catch (err) {
    console.error("GET /api/graduates/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to load graduate." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const existing = await prisma.graduate.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json(
        { error: "Graduate not found." },
        { status: 404 }
      );
    }

    const formData = await request.formData();

    const fullName = String(formData.get("fullName") ?? existing.fullName).trim();
    const course = String(formData.get("course") ?? existing.course).trim();
    const honorsRaw = formData.has("honors")
      ? String(formData.get("honors") ?? "").trim()
      : existing.honors ?? "";
    const honors = honorsRaw.length > 0 ? honorsRaw : null;
    const qrCodeInput = String(formData.get("qrCode") ?? existing.qrCode).trim().toUpperCase();

    if (!fullName || !course) {
      return NextResponse.json(
        { error: "Full name and course are required." },
        { status: 400 }
      );
    }

    if (qrCodeInput !== existing.qrCode) {
      const conflict = await prisma.graduate.findUnique({
        where: { qrCode: qrCodeInput },
      });
      if (conflict && conflict.id !== id) {
        return NextResponse.json(
          { error: `QR code "${qrCodeInput}" is already in use.` },
          { status: 409 }
        );
      }
    }

    let photoUrl = existing.photoUrl;
    const removePhoto = formData.get("removePhoto") === "true";
    const photoFile = formData.get("photo");
    if (photoFile instanceof File && photoFile.size > 0) {
      const newUrl = await saveUploadedFile(photoFile, "photos");
      await deleteLocalUpload(existing.photoUrl);
      photoUrl = newUrl;
    } else if (removePhoto) {
      await deleteLocalUpload(existing.photoUrl);
      photoUrl = null;
    }

    let audioUrl = existing.audioUrl;
    const removeAudio = formData.get("removeAudio") === "true";
    const audioFile = formData.get("audio");
    if (audioFile instanceof File && audioFile.size > 0) {
      const newUrl = await saveUploadedFile(audioFile, "audio");
      await deleteLocalUpload(existing.audioUrl);
      audioUrl = newUrl;
    } else if (removeAudio) {
      await deleteLocalUpload(existing.audioUrl);
      audioUrl = null;
    }

    const updated = await prisma.graduate.update({
      where: { id },
      data: {
        fullName,
        course,
        honors,
        qrCode: qrCodeInput,
        photoUrl,
        audioUrl,
      },
    });

    await syncAndBroadcast();

    return NextResponse.json({ graduate: toGraduateDTO(updated) });
  } catch (err) {
    console.error("PATCH /api/graduates/[id] error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update graduate." },
      { status: 400 }
    );
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const existing = await prisma.graduate.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json(
        { error: "Graduate not found." },
        { status: 404 }
      );
    }

    await prisma.$transaction(async (tx) => {
      const state = await tx.ceremonyState.findUnique({ where: { id: 1 } });
      if (state?.currentGraduateId === id) {
        await tx.ceremonyState.update({
          where: { id: 1 },
          data: { currentGraduateId: null },
        });
      }
      await tx.graduate.delete({ where: { id } });
    });

    await Promise.all([
      deleteLocalUpload(existing.photoUrl),
      deleteLocalUpload(existing.audioUrl),
    ]);

    await syncAndBroadcast();

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/graduates/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to delete graduate." },
      { status: 500 }
    );
  }
}
