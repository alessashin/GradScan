import { NextRequest, NextResponse } from "next/server";
import {
  advanceToNextGraduate,
  clearStage,
  moveInQueue,
  promoteGraduateToStage,
  removeFromQueue,
  replayCurrentStageAudio,
  resetAllStatuses,
  resetGraduateStatus,
  scanGraduateByCode,
} from "@/lib/ceremony-service";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      action: string;
      graduateId?: string;
      qrCode?: string;
      direction?: "up" | "down";
      destination?: "COMPLETED" | "REGISTERED";
    };

    switch (body.action) {
      case "next": {
        const result = await advanceToNextGraduate();
        return NextResponse.json({ ok: true, ...result });
      }
      case "promote": {
        if (!body.graduateId) {
          return NextResponse.json(
            { error: "graduateId is required." },
            { status: 400 }
          );
        }
        const result = await promoteGraduateToStage(body.graduateId);
        return NextResponse.json({ ok: true, ...result });
      }
      case "clearStage": {
        const snapshot = await clearStage(body.destination ?? "COMPLETED");
        return NextResponse.json({ ok: true, snapshot });
      }
      case "replayAudio": {
        const graduate = await replayCurrentStageAudio();
        if (!graduate) {
          return NextResponse.json(
            { error: "No graduate is currently on stage." },
            { status: 404 }
          );
        }
        return NextResponse.json({ ok: true, graduate });
      }
      case "moveQueue": {
        if (!body.graduateId || !body.direction) {
          return NextResponse.json(
            { error: "graduateId and direction are required." },
            { status: 400 }
          );
        }
        const snapshot = await moveInQueue(body.graduateId, body.direction);
        return NextResponse.json({ ok: true, snapshot });
      }
      case "removeFromQueue": {
        if (!body.graduateId) {
          return NextResponse.json(
            { error: "graduateId is required." },
            { status: 400 }
          );
        }
        const snapshot = await removeFromQueue(body.graduateId);
        return NextResponse.json({ ok: true, snapshot });
      }
      case "enqueue": {
        if (!body.qrCode) {
          return NextResponse.json(
            { error: "qrCode is required." },
            { status: 400 }
          );
        }
        const result = await scanGraduateByCode(body.qrCode);
        return NextResponse.json(result, { status: result.ok ? 200 : 409 });
      }
      case "resetGraduate": {
        if (!body.graduateId) {
          return NextResponse.json(
            { error: "graduateId is required." },
            { status: 400 }
          );
        }
        const snapshot = await resetGraduateStatus(body.graduateId);
        return NextResponse.json({ ok: true, snapshot });
      }
      case "resetAll": {
        const snapshot = await resetAllStatuses();
        return NextResponse.json({ ok: true, snapshot });
      }
      default:
        return NextResponse.json(
          { error: `Unknown control action "${body.action}".` },
          { status: 400 }
        );
    }
  } catch (err) {
    console.error("POST /api/ceremony/control error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Control action failed." },
      { status: 500 }
    );
  }
}
