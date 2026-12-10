// /js/goriant-ads-config.js: tells goriant-portal.js which ad provider games on goriant.com use (T2.3).
// Generated from src/data/monetization.ts: provider "none" until `adsense.inGame` and `adsense.client` are set.
import type { APIRoute } from "astro";
import { adsense } from "../../data/monetization";

export const GET: APIRoute = () => {
  const cfg =
    adsense.inGame && adsense.client
      ? { provider: "adsense", client: adsense.client, test: adsense.inGameTest }
      : { provider: "none" };
  const body = `window.GORIANT_PORTAL = window.GORIANT_PORTAL || ${JSON.stringify(cfg)};\n`;
  return new Response(body, { headers: { "Content-Type": "text/javascript; charset=utf-8" } });
};
