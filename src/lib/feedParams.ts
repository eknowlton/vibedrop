import {
  DEFAULT_PAGE_SIZE,
  FEED_SORTS,
  TOP_TIMEFRAMES,
  type FeedSort,
  type Timeframe,
} from "./constants";

export interface RawFeedSearchParams {
  sort?: string;
  timeframe?: string;
  category?: string;
  tool?: string;
  q?: string;
  page?: string;
}

const timeframeIds = TOP_TIMEFRAMES.map((t) => t.id) as string[];

export function parseFeedSearchParams(
  params: RawFeedSearchParams,
  defaultSort: FeedSort = "hot",
) {
  const sort: FeedSort =
    params.sort && FEED_SORTS.includes(params.sort as FeedSort)
      ? (params.sort as FeedSort)
      : defaultSort;

  const timeframe: Timeframe =
    params.timeframe && timeframeIds.includes(params.timeframe)
      ? (params.timeframe as Timeframe)
      : "all";

  const category = params.category || "all";
  const tool = params.tool || "all";
  const search = params.q || "";
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);

  return {
    sort,
    timeframe,
    category,
    tool,
    search,
    page,
    pageSize: DEFAULT_PAGE_SIZE,
  };
}
