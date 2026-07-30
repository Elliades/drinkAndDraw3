import { NextResponse } from "next/server";
import { buildServiceHealth, healthHttpStatus } from "@/lib/service-health";

export const dynamic = "force-dynamic";

export async function GET() {
  const body = await buildServiceHealth("drinkanddraw");
  return NextResponse.json(body, { status: healthHttpStatus(body.status) });
}
