import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/auth";
import { verifyLiveClaim } from "@/lib/repository";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ slug: string; claimId: string }> },
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { slug, claimId } = await context.params;
    const result = await verifyLiveClaim(slug, claimId, session.user.id);

    switch (result.status) {
      case "not_found":
        return NextResponse.json({ error: "Claim not found" }, { status: 404 });
      case "forbidden":
        return NextResponse.json({ error: result.error }, { status: 403 });
      case "already_claimed":
        return NextResponse.json(
          { error: "This app has already been claimed by another maker." },
          { status: 409 },
        );
      case "verification_failed":
        return NextResponse.json(
          { error: result.reason, verified: false },
          { status: 422 },
        );
      case "approved":
        return NextResponse.json({
          verified: true,
          claim: result.claim,
          app: result.app,
        });
    }
  } catch (err) {
    console.error("POST /api/apps/[slug]/claims/[claimId]/verify failed:", err);
    return NextResponse.json(
      { error: "Failed to verify claim" },
      { status: 500 },
    );
  }
}
