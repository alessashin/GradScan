import { NextRequest, NextResponse } from "next/server";
import { scanGraduateByCode } from "@/lib/ceremony-service";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as { code?: string };
    const result = await scanGraduateByCode(body.code ?? "");

    if (result.ok) {
      return NextResponse.json(result, { status: 200 });
    }

    if (result.code === "NOT_FOUND") {
      return NextResponse.json(result, { status: 404 });
    }

    if (result.code === "INVALID_INPUT") {
      return NextResponse.json(result, { status: 400 });
    }

    return NextResponse.json(result, { status: 409 });
  } catch (err) {
    console.error("POST /api/scan error:", err);
    return NextResponse.json(
      {
        ok: false,
        code: "ERROR",
        message: "Server error while processing scan.",
      },
      { status: 500 }
    );
  }
}
