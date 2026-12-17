import { NextRequest, NextResponse } from "next/server";
import {
  getCeremonySnapshot,
  updateCeremonySettings,
} from "@/lib/ceremony-service";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const snapshot = await getCeremonySnapshot();
    return NextResponse.json(snapshot);
  } catch (err) {
    console.error("GET /api/ceremony error:", err);
    return NextResponse.json(
      { error: "Failed to load ceremony state." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      institutionName?: string;
      ceremonyTitle?: string;
      isPaused?: boolean;
    };

    const snapshot = await updateCeremonySettings(body);
    return NextResponse.json(snapshot);
  } catch (err) {
    console.error("PATCH /api/ceremony error:", err);
    return NextResponse.json(
      { error: "Failed to update ceremony settings." },
      { status: 500 }
    );
  }
}
