import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/db/client";
import { getReferenceById } from "@/services/references";

export const dynamic = "force-dynamic";

/** Detected 2D landmarks of a reference, used for "find similar poses" / "edit this pose". */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [prediction, item] = await Promise.all([
    prisma.posePrediction.findUnique({
      where: { referenceId: id },
      select: { rawLandmarks2d: true },
    }),
    getReferenceById(id),
  ]);
  if (!item || !Array.isArray(prediction?.rawLandmarks2d)) {
    return NextResponse.json({ error: "No pose for this reference" }, { status: 404 });
  }
  return NextResponse.json({
    landmarks: prediction.rawLandmarks2d,
    width: item.width,
    height: item.height,
    item,
  });
}
