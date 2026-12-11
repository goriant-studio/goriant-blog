import type { APIContext } from "astro";
import { jsonFeed } from "../../lib/rss";

export const GET = (context: APIContext) => jsonFeed(context.site, "vi");
