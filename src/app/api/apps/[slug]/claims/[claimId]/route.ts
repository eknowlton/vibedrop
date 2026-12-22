import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/auth";
import { cancelPendingClaim, reviewAppClaim } from "@/lib/repository";
import { reviewClaimSchema } from "@/lib/validation";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ slug: string; claimId: string }> },
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json().catch(() => null);
    const parsed = reviewClaimSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 },
      );
    }

    const { slug, claimId } = await context.params;
    const result = await reviewAppClaim(
      slug,
      claimId,
      session.user.id,
      parsed.data,
    );

    if (result.status === "not_found") {
      return NextResponse.json({ error: "Claim not found" }, { status: 404 });
    }
    if (result.status === "forbidden") {
      return NextResponse.json(
        { error: "Only admins can review authorship claims" },
        { status: 403 },
      );
    }
    if (result.status === "conflict") {
      return NextResponse.json({ error: result.error }, { status: 409 });
    }

    return NextResponse.json({ claim: result.claim, app: result.app });
  } catch (err) {
    console.error("PATCH /api/apps/[slug]/claims/[claimId] failed:", err);
    return NextResponse.json(
      { error: "Failed to review claim" },
      { status: 500 },
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ slug: string; claimId: string }> },
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { slug, claimId } = await context.params;
    const status = await cancelPendingClaim(slug, claimId, session.user.id);
    if (status === "not_found") {
      return NextResponse.json({ error: "Claim not found" }, { status: 404 });
    }
    if (status === "forbidden") {
      return NextResponse.json(
        { error: "You can only cancel your own pending claims" },
        { status: 403 },
      );
    }

    return NextResponse.json({ deleted: true });
  } catch (err) {
    console.error("DELETE /api/apps/[slug]/claims/[claimId] failed:", err);
    return NextResponse.json(
      { error: "Failed to cancel claim" },
      { status: 500 },
    );
  }
}
