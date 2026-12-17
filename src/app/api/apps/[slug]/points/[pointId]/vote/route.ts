import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/auth";
import { castPointVote } from "@/lib/repository";
import { voteSchema } from "@/lib/validation";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string; pointId: string }> },
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json(
        { error: "Sign in to vote on pros and cons" },
        { status: 401 },
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = voteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid vote value" }, { status: 400 });
    }

    const { slug, pointId } = await context.params;
    const result = await castPointVote(
      slug,
      pointId,
      session.user.id,
      parsed.data.value,
    );
    if (!result) {
      return NextResponse.json({ error: "Point not found" }, { status: 404 });
    }

    return NextResponse.json(result);
  } catch (err) {
    console.error("POST /api/apps/[slug]/points/[pointId]/vote failed:", err);
    return NextResponse.json(
      { error: "Failed to record vote" },
      { status: 500 },
    );
  }
}
