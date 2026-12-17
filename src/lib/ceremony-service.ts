import type { CeremonyState, Graduate, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  broadcastCeremonySnapshot,
  broadcastStageAnnouncement,
} from "@/lib/socket-server";
import type {
  CeremonySettingsDTO,
  CeremonySnapshot,
  GraduateDTO,
  GraduateStatus,
  ScanResponse,
} from "@/types/ceremony";

export function toGraduateDTO(g: Graduate): GraduateDTO {
  return {
    id: g.id,
    qrCode: g.qrCode,
    fullName: g.fullName,
    course: g.course,
    honors: g.honors ?? null,
    photoUrl: g.photoUrl ?? null,
    audioUrl: g.audioUrl ?? null,
    status: g.status as GraduateStatus,
    queuePosition: g.queuePosition ?? null,
    scannedAt: g.scannedAt ? g.scannedAt.toISOString() : null,
    presentedAt: g.presentedAt ? g.presentedAt.toISOString() : null,
    completedAt: g.completedAt ? g.completedAt.toISOString() : null,
    createdAt: g.createdAt.toISOString(),
    updatedAt: g.updatedAt.toISOString(),
  };
}

export function toCeremonyDTO(c: CeremonyState): CeremonySettingsDTO {
  return {
    id: c.id,
    institutionName: c.institutionName,
    ceremonyTitle: c.ceremonyTitle,
    currentGraduateId: c.currentGraduateId ?? null,
    isPaused: c.isPaused,
    updatedAt: c.updatedAt.toISOString(),
  };
}

async function ensureCeremonyState(): Promise<CeremonyState> {
  return prisma.ceremonyState.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      institutionName: "GradScan University",
      ceremonyTitle: "2026 Commencement Exercises",
      currentGraduateId: null,
      isPaused: false,
    },
  });
}

export async function getCeremonySnapshot(): Promise<CeremonySnapshot> {
  const [ceremony, allGraduates] = await Promise.all([
    ensureCeremonyState(),
    prisma.graduate.findMany({
      orderBy: [{ createdAt: "asc" }],
    }),
  ]);

  const dtos = allGraduates.map(toGraduateDTO);

  const queue = dtos
    .filter((g) => g.status === "ON_DECK")
    .sort((a, b) => {
      const posDiff = (a.queuePosition ?? 999999) - (b.queuePosition ?? 999999);
      if (posDiff !== 0) return posDiff;
      return (a.scannedAt ?? "").localeCompare(b.scannedAt ?? "");
    });

  let currentGraduate =
    dtos.find((g) => g.status === "ON_STAGE") ??
    (ceremony.currentGraduateId
      ? dtos.find((g) => g.id === ceremony.currentGraduateId) ?? null
      : null);

  if (currentGraduate && currentGraduate.status !== "ON_STAGE") {
    currentGraduate = null;
  }

  const stats = {
    total: dtos.length,
    registered: dtos.filter((g) => g.status === "REGISTERED").length,
    onDeck: queue.length,
    onStage: currentGraduate ? 1 : 0,
    completed: dtos.filter((g) => g.status === "COMPLETED").length,
  };

  return {
    ceremony: toCeremonyDTO(ceremony),
    currentGraduate,
    queue,
    graduates: dtos,
    stats,
  };
}

async function reindexQueue(tx: Prisma.TransactionClient): Promise<void> {
  const remaining = await tx.graduate.findMany({
    where: { status: "ON_DECK" },
    orderBy: [{ queuePosition: "asc" }, { scannedAt: "asc" }],
  });

  for (let i = 0; i < remaining.length; i++) {
    if (remaining[i].queuePosition !== i + 1) {
      await tx.graduate.update({
        where: { id: remaining[i].id },
        data: { queuePosition: i + 1 },
      });
    }
  }
}

export async function syncAndBroadcast(): Promise<CeremonySnapshot> {
  const snapshot = await getCeremonySnapshot();
  broadcastCeremonySnapshot(snapshot);
  return snapshot;
}

export async function scanGraduateByCode(rawCode: string): Promise<ScanResponse> {
  const cleaned = rawCode.trim();
  if (!cleaned) {
    return {
      ok: false,
      code: "INVALID_INPUT",
      message: "Empty QR code value.",
    };
  }

  // Support either raw QR code text (e.g. GRAD-2026-001) or JSON payload {"qrCode": "..."}
  let lookupCode = cleaned;
  if (cleaned.startsWith("{")) {
    try {
      const parsed = JSON.parse(cleaned) as { qrCode?: string; id?: string };
      lookupCode = (parsed.qrCode || parsed.id || cleaned).trim();
    } catch {
      lookupCode = cleaned;
    }
  }

  const result = await prisma.$transaction(async (tx) => {
    const graduate =
      (await tx.graduate.findFirst({
        where: {
          OR: [{ qrCode: lookupCode }, { id: lookupCode }],
        },
      })) ??
      (await tx.graduate.findFirst({
        where: {
          qrCode: lookupCode.toUpperCase(),
        },
      }));

    if (!graduate) {
      return {
        ok: false as const,
        code: "NOT_FOUND" as const,
        message: `No graduate found for QR code "${lookupCode}".`,
      };
    }

    if (graduate.status === "ON_DECK") {
      const ahead = await tx.graduate.count({
        where: {
          status: "ON_DECK",
          queuePosition: { lte: graduate.queuePosition ?? 999999 },
        },
      });
      return {
        ok: false as const,
        code: "DUPLICATE_ON_DECK" as const,
        message: `${graduate.fullName} is already in the On Deck queue (#${ahead || graduate.queuePosition || 1}).`,
        graduate: toGraduateDTO(graduate),
        queuePosition: ahead || graduate.queuePosition,
      };
    }

    if (graduate.status === "ON_STAGE") {
      return {
        ok: false as const,
        code: "DUPLICATE_ON_STAGE" as const,
        message: `${graduate.fullName} is currently being presented on stage.`,
        graduate: toGraduateDTO(graduate),
      };
    }

    if (graduate.status === "COMPLETED") {
      return {
        ok: false as const,
        code: "DUPLICATE_COMPLETED" as const,
        message: `${graduate.fullName} has already completed their stage walk. Ask Admin to reset if needed.`,
        graduate: toGraduateDTO(graduate),
      };
    }

    const maxAgg = await tx.graduate.aggregate({
      where: { status: "ON_DECK" },
      _max: { queuePosition: true },
    });

    const nextPosition = (maxAgg._max.queuePosition ?? 0) + 1;

    const updated = await tx.graduate.update({
      where: { id: graduate.id },
      data: {
        status: "ON_DECK",
        queuePosition: nextPosition,
        scannedAt: new Date(),
      },
    });

    const queueOrder = await tx.graduate.count({
      where: { status: "ON_DECK" },
    });

    return {
      ok: true as const,
      code: "QUEUED" as const,
      message: `${updated.fullName} added to On Deck queue (#${queueOrder}).`,
      graduate: toGraduateDTO(updated),
      queuePosition: queueOrder,
    };
  });

  if (result.ok) {
    const snapshot = await syncAndBroadcast();
    return { ...result, snapshot };
  }

  return result;
}

export async function advanceToNextGraduate(): Promise<{
  snapshot: CeremonySnapshot;
  announced: GraduateDTO | null;
}> {
  const announced = await prisma.$transaction(async (tx) => {
    const now = new Date();

    // Mark current ON_STAGE graduate(s) as COMPLETED
    await tx.graduate.updateMany({
      where: { status: "ON_STAGE" },
      data: {
        status: "COMPLETED",
        completedAt: now,
        queuePosition: null,
      },
    });

    // Find next ON_DECK graduate
    const nextUp = await tx.graduate.findFirst({
      where: { status: "ON_DECK" },
      orderBy: [{ queuePosition: "asc" }, { scannedAt: "asc" }],
    });

    if (!nextUp) {
      await tx.ceremonyState.upsert({
        where: { id: 1 },
        update: { currentGraduateId: null },
        create: { id: 1, currentGraduateId: null },
      });
      return null;
    }

    const promoted = await tx.graduate.update({
      where: { id: nextUp.id },
      data: {
        status: "ON_STAGE",
        queuePosition: null,
        presentedAt: now,
      },
    });

    await tx.ceremonyState.upsert({
      where: { id: 1 },
      update: { currentGraduateId: promoted.id },
      create: { id: 1, currentGraduateId: promoted.id },
    });

    await reindexQueue(tx);

    return toGraduateDTO(promoted);
  });

  const snapshot = await syncAndBroadcast();
  if (announced) {
    broadcastStageAnnouncement(announced, false);
  }
  return { snapshot, announced };
}

export async function promoteGraduateToStage(graduateId: string): Promise<{
  snapshot: CeremonySnapshot;
  announced: GraduateDTO;
}> {
  const announced = await prisma.$transaction(async (tx) => {
    const target = await tx.graduate.findUnique({ where: { id: graduateId } });
    if (!target) {
      throw new Error("Graduate not found.");
    }

    const now = new Date();

    // Mark any OTHER on-stage graduate as COMPLETED
    await tx.graduate.updateMany({
      where: {
        status: "ON_STAGE",
        id: { not: graduateId },
      },
      data: {
        status: "COMPLETED",
        completedAt: now,
        queuePosition: null,
      },
    });

    const promoted = await tx.graduate.update({
      where: { id: graduateId },
      data: {
        status: "ON_STAGE",
        queuePosition: null,
        presentedAt: now,
        scannedAt: target.scannedAt ?? now,
      },
    });

    await tx.ceremonyState.upsert({
      where: { id: 1 },
      update: { currentGraduateId: promoted.id },
      create: { id: 1, currentGraduateId: promoted.id },
    });

    await reindexQueue(tx);

    return toGraduateDTO(promoted);
  });

  const snapshot = await syncAndBroadcast();
  broadcastStageAnnouncement(announced, false);
  return { snapshot, announced };
}

export async function clearStage(
  destination: "COMPLETED" | "REGISTERED" = "COMPLETED"
): Promise<CeremonySnapshot> {
  await prisma.$transaction(async (tx) => {
    const now = new Date();
    await tx.graduate.updateMany({
      where: { status: "ON_STAGE" },
      data:
        destination === "COMPLETED"
          ? {
              status: "COMPLETED",
              completedAt: now,
              queuePosition: null,
            }
          : {
              status: "REGISTERED",
              queuePosition: null,
              scannedAt: null,
              presentedAt: null,
            },
    });

    await tx.ceremonyState.upsert({
      where: { id: 1 },
      update: { currentGraduateId: null },
      create: { id: 1, currentGraduateId: null },
    });
  });

  return syncAndBroadcast();
}

export async function replayCurrentStageAudio(): Promise<
  | { ok: true; graduate: GraduateDTO }
  | { ok: false; reason: "NO_GRADUATE" | "NO_AUDIO"; error: string }
> {
  const current = await prisma.graduate.findFirst({
    where: { status: "ON_STAGE" },
  });
  if (!current) {
    return {
      ok: false,
      reason: "NO_GRADUATE",
      error: "No graduate is currently on stage.",
    };
  }
  if (!current.audioUrl) {
    return {
      ok: false,
      reason: "NO_AUDIO",
      error: `${current.fullName} does not have an audio announcement uploaded.`,
    };
  }
  const dto = toGraduateDTO(current);
  broadcastStageAnnouncement(dto, true);
  return { ok: true, graduate: dto };
}

export async function moveInQueue(
  graduateId: string,
  direction: "up" | "down"
): Promise<CeremonySnapshot> {
  await prisma.$transaction(async (tx) => {
    const queued = await tx.graduate.findMany({
      where: { status: "ON_DECK" },
      orderBy: [{ queuePosition: "asc" }, { scannedAt: "asc" }],
    });

    const index = queued.findIndex((g) => g.id === graduateId);
    if (index === -1) return;

    const swapIndex = direction === "up" ? index - 1 : index + 1;
    if (swapIndex < 0 || swapIndex >= queued.length) return;

    const reordered = [...queued];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(swapIndex, 0, moved);

    for (let i = 0; i < reordered.length; i++) {
      await tx.graduate.update({
        where: { id: reordered[i].id },
        data: { queuePosition: i + 1 },
      });
    }
  });

  return syncAndBroadcast();
}

export async function removeFromQueue(
  graduateId: string
): Promise<CeremonySnapshot> {
  await prisma.$transaction(async (tx) => {
    const grad = await tx.graduate.findUnique({ where: { id: graduateId } });
    if (!grad) return;

    await tx.graduate.update({
      where: { id: graduateId },
      data: {
        status: "REGISTERED",
        queuePosition: null,
        scannedAt: null,
      },
    });

    await reindexQueue(tx);
  });

  return syncAndBroadcast();
}

export async function resetGraduateStatus(
  graduateId: string
): Promise<CeremonySnapshot> {
  await prisma.$transaction(async (tx) => {
    const grad = await tx.graduate.findUnique({ where: { id: graduateId } });
    if (!grad) return;

    await tx.graduate.update({
      where: { id: graduateId },
      data: {
        status: "REGISTERED",
        queuePosition: null,
        scannedAt: null,
        presentedAt: null,
        completedAt: null,
      },
    });

    if (grad.status === "ON_DECK") {
      await reindexQueue(tx);
    }

    const state = await tx.ceremonyState.findUnique({ where: { id: 1 } });
    if (state?.currentGraduateId === graduateId) {
      await tx.ceremonyState.update({
        where: { id: 1 },
        data: { currentGraduateId: null },
      });
    }
  });

  return syncAndBroadcast();
}

export async function resetAllStatuses(): Promise<CeremonySnapshot> {
  await prisma.$transaction(async (tx) => {
    await tx.graduate.updateMany({
      data: {
        status: "REGISTERED",
        queuePosition: null,
        scannedAt: null,
        presentedAt: null,
        completedAt: null,
      },
    });

    await tx.ceremonyState.upsert({
      where: { id: 1 },
      update: { currentGraduateId: null },
      create: { id: 1, currentGraduateId: null },
    });
  });

  return syncAndBroadcast();
}

export async function updateCeremonySettings(data: {
  institutionName?: string;
  ceremonyTitle?: string;
  isPaused?: boolean;
}): Promise<CeremonySnapshot> {
  await prisma.ceremonyState.upsert({
    where: { id: 1 },
    update: {
      ...(data.institutionName !== undefined && {
        institutionName: data.institutionName.trim() || "GradScan University",
      }),
      ...(data.ceremonyTitle !== undefined && {
        ceremonyTitle:
          data.ceremonyTitle.trim() || "2026 Commencement Exercises",
      }),
      ...(data.isPaused !== undefined && { isPaused: data.isPaused }),
    },
    create: {
      id: 1,
      institutionName: data.institutionName?.trim() || "GradScan University",
      ceremonyTitle:
        data.ceremonyTitle?.trim() || "2026 Commencement Exercises",
      isPaused: data.isPaused ?? false,
    },
  });

  return syncAndBroadcast();
}
