/**
 * Affiliate links (T4.3). Posts link to `/go/<id>` instead of the raw URL:
 *  - /go/<id> is a small redirect page (noindex, blocked in robots.txt) to `ref` when set, else to `url`;
 *  - clicks send a GA4 `affiliate_click` event;
 *  - a post linking to a /go/<id> that has a `ref` shows the affiliate disclosure line automatically.
 *
 * Only list tools Goriant really uses. Fill `ref` with your referral link once you have one; until then
 * /go/<id> simply sends people to the normal site (no commission, still honest).
 */
export interface Affiliate {
  id: string;
  name: string;
  /** Normal homepage, used while there is no referral link. */
  url: string;
  /** Referral / affiliate link. */
  ref?: string;
}

export const affiliates: Affiliate[] = [
  { id: "cloudflare", name: "Cloudflare", url: "https://www.cloudflare.com/" },
  // Add the VPS provider that runs api.goriant.com / neon.goriant.com here with its referral link, e.g.
  // { id: "vps", name: "<provider>", url: "https://<provider>/", ref: "https://<provider>/?ref=…" },
  { id: "godot", name: "Godot Engine", url: "https://godotengine.org/" },
  { id: "threejs", name: "Three.js", url: "https://threejs.org/" },
  { id: "phaser", name: "Phaser", url: "https://phaser.io/" },
  { id: "humble", name: "Humble Bundle", url: "https://www.humblebundle.com/", ref: "" },
  { id: "itch", name: "itch.io", url: "https://itch.io/" },
];

export const affiliateTarget = (a: Affiliate) => a.ref || a.url;

/** True when a post body links to at least one /go/<id> that has a referral link (then the disclosure shows). */
export const hasAffiliateLinks = (body: string | undefined) =>
  [...(body ?? "").matchAll(/\]\(\/go\/([a-z0-9-]+)/g)].some(([, id]) => !!affiliates.find((a) => a.id === id)?.ref);
