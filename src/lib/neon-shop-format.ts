// Formatting + DOM helpers shared by the scripts of /admin/neon-shop.

export const nf = new Intl.NumberFormat("vi-VN");

export const usd = (cents: number) => `$${(Number(cents || 0) / 100).toFixed(2)}`;

export const pct = (v: number | null | undefined) => (v === null || v === undefined ? "—" : `${(v * 100).toFixed(1)}%`);

/** wei (string) → RON with 2 decimals, using BigInt so large sums stay exact. */
export function ron(wei: string) {
  const centi = BigInt(String(wei || "0").split(".")[0]) / 10n ** 16n;
  return `${nf.format(Number(centi / 100n))},${(centi % 100n).toString().padStart(2, "0")}`;
}

/** "2026-12-07…" → "07/12/2026" (string slicing, so no timezone shift). */
export const longDay = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
export const shortDay = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

const timeFmt = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/** ISO timestamp → "10/12/2026, 09:15" in Vietnam time. */
export const vnTime = (iso: string | null) => (iso ? timeFmt.format(new Date(iso)) : "—");

/** "0x1234…abcd" for wallets, hashes and long ids. */
export const short = (s: string | null, keep = 6) => (!s ? "—" : s.length <= keep * 2 + 1 ? s : `${s.slice(0, keep)}…${s.slice(-4)}`);

// Build elements with textContent only: API data is never inserted as HTML.
export function el(tag: string, cls: string, text?: string) {
  const e = document.createElement(tag);
  e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

export function emptyRow(cols: number, text: string) {
  const td = el("td", "px-4 py-3 text-neutral-400", text) as HTMLTableCellElement;
  td.colSpan = cols;
  const tr = el("tr", "");
  tr.append(td);
  return tr;
}

/** Order status label: text + tone, never color alone. */
export const STATUS_LABEL: Record<string, { text: string; cls: string }> = {
  paid: { text: "✓ Đã trả", cls: "text-emerald-300" },
  quoted: { text: "… Chờ trả", cls: "text-neutral-300" },
  expired: { text: "– Hết hạn", cls: "text-neutral-500" },
  mismatch: { text: "⚠ Mismatch", cls: "text-amber-300 font-semibold" },
};

export function statusCell(status: string) {
  const s = STATUS_LABEL[status] ?? { text: status, cls: "" };
  return el("td", `px-4 py-2 whitespace-nowrap ${s.cls}`, s.text);
}

/** Link that opens outside (explorer), or a plain short text when there is no URL. */
export function txCell(hash: string | null, url: string | null) {
  const td = el("td", "px-4 py-2 font-mono text-xs");
  if (url) {
    const a = el("a", "text-blue-300 hover:underline", short(hash)) as HTMLAnchorElement;
    a.href = url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    td.append(a);
  } else {
    td.textContent = short(hash);
  }
  return td;
}
