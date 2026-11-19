import { NextResponse, type NextRequest } from "next/server";
import { listRelatedReferences } from "@/services/related-references";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { searchParams } = new URL(req.url);
  const page = Math.max(1, Number.parseInt(searchParams.get("page") ?? "1", 10) || 1);
  const pageSize = Math.min(
    100,
    Math.max(1, Number.parseInt(searchParams.get("pageSize") ?? "30", 10) || 30),
  );
  return NextResponse.json(await listRelatedReferences(id, { page, pageSize }));
}
