import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/auth";
import {
  deleteApp,
  getAppBySlugOrId,
  listTopProsAndCons,
  updateApp,
} from "@/lib/repository";
import { createAppSchema } from "@/lib/validation";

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
    const points = await listTopProsAndCons(app.id, app.author.id, viewerId);
    return NextResponse.json({ app, ...points });
  } catch (err) {
    console.error("GET /api/apps/[slug] failed:", err);
    return NextResponse.json({ error: "Failed to load app" }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json(
        { error: "Sign in to edit submissions" },
        { status: 401 },
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = createAppSchema.safeParse(body);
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
    const result = await updateApp(slug, session.user.id, parsed.data);

    if (result.status === "not_found") {
      return NextResponse.json({ error: "App not found" }, { status: 404 });
    }
    if (result.status === "forbidden") {
      return NextResponse.json(
        { error: "You do not have permission to edit this submission" },
        { status: 403 },
      );
    }

    return NextResponse.json({ app: result.app });
  } catch (err) {
    console.error("PATCH /api/apps/[slug] failed:", err);
    return NextResponse.json({ error: "Failed to update app" }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { slug } = await context.params;
    const status = await deleteApp(slug, session.user.id);
    if (status === "not_found") {
      return NextResponse.json({ error: "App not found" }, { status: 404 });
    }
    if (status === "forbidden") {
      return NextResponse.json(
        { error: "You do not have permission to delete this submission" },
        { status: 403 },
      );
    }
    return NextResponse.json({ deleted: true });
  } catch (err) {
    console.error("DELETE /api/apps/[slug] failed:", err);
    return NextResponse.json({ error: "Failed to delete app" }, { status: 500 });
  }
}
