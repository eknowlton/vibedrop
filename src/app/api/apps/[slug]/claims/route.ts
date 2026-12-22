import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/auth";
import { createAppClaim, listClaimsForApp } from "@/lib/repository";
import { createClaimSchema } from "@/lib/validation";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ claims: [] });
    }
    const { slug } = await context.params;
    const claims = await listClaimsForApp(slug, session.user.id);
    return NextResponse.json({ claims });
  } catch (err) {
    console.error("GET /api/apps/[slug]/claims failed:", err);
    return NextResponse.json(
      { error: "Failed to load claims" },
      { status: 500 },
    );
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json(
        { error: "Sign in to claim authorship" },
        { status: 401 },
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = createClaimSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 },
      );
    }

    const { slug } = await context.params;
    const result = await createAppClaim(slug, session.user.id, parsed.data);

    switch (result.status) {
      case "not_found":
        return NextResponse.json({ error: "App not found" }, { status: 404 });
      case "already_author":
        return NextResponse.json(
          { error: "You are already the author of this app" },
          { status: 409 },
        );
      case "already_claimed":
        return NextResponse.json(
          {
            error:
              "This app already has a verified maker. Submit a manual claim if you need an admin to review a dispute.",
          },
          { status: 409 },
        );
      case "conflict":
        return NextResponse.json({ error: result.error }, { status: 409 });
      case "forbidden":
        return NextResponse.json({ error: result.error }, { status: 403 });
      case "approved":
        return NextResponse.json(
          { claim: result.claim, app: result.app },
          { status: 201 },
        );
      case "pending":
        return NextResponse.json({ claim: result.claim }, { status: 201 });
    }
  } catch (err) {
    console.error("POST /api/apps/[slug]/claims failed:", err);
    return NextResponse.json(
      { error: "Failed to submit claim" },
      { status: 500 },
    );
  }
}
