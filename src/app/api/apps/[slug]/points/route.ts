import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/auth";
import {
  createAppPoint,
  getAppBySlugOrId,
  listTopProsAndCons,
} from "@/lib/repository";
import { createPointSchema } from "@/lib/validation";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  try {
    const { slug } = await context.params;
    const session = await auth();
    const viewerId = session?.user?.id ?? null;
    const app = await getAppBySlugOrId(slug, viewerId);
    if (!app) {
      return NextResponse.json({ error: "App not found" }, { status: 404 });
    }

    const topData = await listTopProsAndCons(app.id, app.author.id, viewerId);
    return NextResponse.json(topData);
  } catch (err) {
    console.error("GET /api/apps/[slug]/points failed:", err);
    return NextResponse.json(
      { error: "Failed to load pros and cons" },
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
        { error: "Sign in to add a pro or con" },
        { status: 401 },
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = createPointSchema.safeParse(body);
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
    const created = await createAppPoint(slug, session.user.id, parsed.data);
    if (!created) {
      return NextResponse.json({ error: "App not found" }, { status: 404 });
    }

    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    console.error("POST /api/apps/[slug]/points failed:", err);
    return NextResponse.json(
      { error: "Failed to add pro or con" },
      { status: 500 },
    );
  }
}
