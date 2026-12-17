import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/auth";
import { castVote } from "@/lib/repository";
import { voteSchema } from "@/lib/validation";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json(
        { error: "Sign in to upvote or downvote apps" },
        { status: 401 },
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = voteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid vote value" }, { status: 400 });
    }

    const { slug } = await context.params;
    const result = await castVote(slug, session.user.id, parsed.data.value);
    if (!result) {
      return NextResponse.json({ error: "App not found" }, { status: 404 });
    }

    return NextResponse.json(result);
  } catch (err) {
    console.error("POST /api/apps/[slug]/vote failed:", err);
    return NextResponse.json({ error: "Failed to record vote" }, { status: 500 });
  }
}
