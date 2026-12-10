// Browser-side helpers shared by the notification bell and the profile page.
// User content is always set via textContent, never innerHTML.

export type Lang = "en" | "vi";
export type AchievementNames = Record<string, [string, string, string]>;

/** Small DOM builder: string children become text nodes. */
export function el(tag: string, props: Record<string, any> = {}, ...kids: any[]): HTMLElement {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "class") e.className = v;
    else if (k === "onclick") e.addEventListener("click", v);
    else e.setAttribute(k, v === true ? "" : String(v));
  }
  for (const kid of kids) if (kid !== null && kid !== undefined && kid !== false) e.append(kid);
  return e;
}

export function avatar(name: string, image: string | null, size = "h-8 w-8 text-xs") {
  const box = el("span", {
    class: `grid ${size} shrink-0 place-items-center overflow-hidden rounded-full bg-pink-400/80 font-bold text-white`,
  });
  if (image) {
    const img = el("img", { src: image, alt: "", loading: "lazy", class: "h-full w-full object-cover" }) as HTMLImageElement;
    img.referrerPolicy = "no-referrer";
    box.append(img);
  } else {
    box.textContent = (name || "?").charAt(0).toUpperCase();
  }
  return box;
}

export const profileUrl = (lang: Lang, id: string) => `/${lang}/u/?id=${encodeURIComponent(id)}`;

/** Comment target → page URL ("blog-en/<slug>" or "game:<slug>"). */
export function targetUrl(lang: Lang, target: string, commentId?: string) {
  const hash = commentId ? `#comment-${commentId}` : "";
  const blog = /^blog-(en|vi)\/([A-Za-z0-9_-]+)$/.exec(target);
  if (blog) return `/${blog[1]}/blog/${blog[2]}/${hash}`;
  const game = /^game:([a-z0-9-]+)$/.exec(target);
  if (game) return `/${lang}/games/${game[1]}/${hash}`;
  return null;
}

/** Achievement id ("explorer", "top10:snake-3d", "season:snake-3d:2026-12") → [icon, name, description]. */
export function achievementLabel(id: string, names: AchievementNames, games: Record<string, string>) {
  const [base, game, season = ""] = id.split(":");
  const def = names[base];
  if (!def) return ["⭐", id, ""] as const;
  const gameName = game ? games[game] ?? game : "";
  const [icon, name, desc] = def;
  const title = game ? `${name} · ${gameName}${season ? ` · ${season}` : ""}` : name;
  return [icon, title, desc.replace("{game}", gameName).replace("{season}", season)] as const;
}

export function relTime(iso: string, lang: Lang) {
  const diff = (new Date(iso).getTime() - Date.now()) / 1000;
  const rtf = new Intl.RelativeTimeFormat(lang === "vi" ? "vi" : "en", { numeric: "auto" });
  const steps: [number, Intl.RelativeTimeFormatUnit][] = [
    [60, "second"], [3600, "minute"], [86400, "hour"], [604800, "day"], [2629800, "week"], [31557600, "month"],
  ];
  const abs = Math.abs(diff);
  let unit: Intl.RelativeTimeFormatUnit = "year";
  let div = 31557600;
  let prev = 1;
  for (const [limit, u] of steps) {
    if (abs < limit) { unit = u; div = prev; break; }
    prev = limit;
  }
  return rtf.format(Math.round(diff / div), unit);
}
