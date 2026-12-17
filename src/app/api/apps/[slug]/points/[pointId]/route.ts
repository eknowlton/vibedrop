import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/auth";
import { deleteAppPoint } from "@/lib/repository";

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ slug: string; pointId: string }> },
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { slug, pointId } = await context.params;
    const topData = await deleteAppPoint(slug, pointId, session.user.id);
    if (!topData) {
      return NextResponse.json(
        { error: "Point not found or permission denied" },
        { status: 404 },
      );
    }

    return NextResponse.json({ topData });
  } catch (err) {
    console.error("DELETE /api/apps/[slug]/points/[pointId] failed:", err);
    return NextResponse.json(
      { error: "Failed to delete point" },
      { status: 500 },
    );
  }
}
