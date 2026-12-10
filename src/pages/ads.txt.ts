// /ads.txt for AdSense (T1.3), generated from src/data/monetization.ts.
import type { APIRoute } from "astro";
import { adsense } from "../data/monetization";

export const GET: APIRoute = () => {
  const pub = adsense.client.replace(/^ca-/, "");
  const body = pub
    ? `google.com, ${pub}, DIRECT, f08c47fec0942fa0\n`
    : "# AdSense is not configured yet (src/data/monetization.ts).\n";
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
};
