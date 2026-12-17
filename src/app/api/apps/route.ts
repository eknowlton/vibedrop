import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/auth";
import {
  DEFAULT_PAGE_SIZE,
  FEED_SORTS,
  TOP_TIMEFRAMES,
  type FeedSort,
  type Timeframe,
} from "@/lib/constants";
import { createApp, listAppsPaginated } from "@/lib/repository";
import { createAppSchema } from "@/lib/validation";

const timeframeIds = TOP_TIMEFRAMES.map((t) => t.id) as string[];

export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    const { searchParams } = req.nextUrl;
    const rawSort = searchParams.get("sort") ?? "hot";
    const sort: FeedSort = FEED_SORTS.includes(rawSort as FeedSort)
      ? (rawSort as FeedSort)
      : "hot";

    const rawTimeframe = searchParams.get("timeframe") ?? "all";
    const timeframe: Timeframe = timeframeIds.includes(rawTimeframe)
      ? (rawTimeframe as Timeframe)
      : "all";

    const page = Number.parseInt(searchParams.get("page") ?? "1", 10) || 1;
    const pageSize =
      Number.parseInt(
        searchParams.get("pageSize") ?? String(DEFAULT_PAGE_SIZE),
        10,
      ) || DEFAULT_PAGE_SIZE;

    const result = await listAppsPaginated({
      sort,
      timeframe,
      category: searchParams.get("category") ?? undefined,
      tool: searchParams.get("tool") ?? undefined,
      search: searchParams.get("q") ?? undefined,
      authorHandle: searchParams.get("author") ?? undefined,
      viewerUserId: session?.user?.id ?? null,
      page,
      pageSize,
    });

    return NextResponse.json({
      apps: result.items,
      pagination: result.pagination,
    });
  } catch (err) {
    console.error("GET /api/apps failed:", err);
    return NextResponse.json({ error: "Failed to load apps" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json(
        { error: "Sign in to submit your app" },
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

    const app = await createApp(session.user.id, parsed.data);
    return NextResponse.json({ app }, { status: 201 });
  } catch (err) {
    console.error("POST /api/apps failed:", err);
    return NextResponse.json({ error: "Failed to create app" }, { status: 500 });
  }
}
