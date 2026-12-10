// Write actions on /admin/neon-shop (grant, revoke, refund, settle): one <dialog>, always preview first,
// then apply with a reason. The neon server re-checks everything on apply and logs it (shop_admin_actions).

import { neonAdminFetch, type AdminApiError } from "./admin-api";
import { el, ron, short, usd, vnTime } from "./neon-shop-format";

export type ActionInput =
  | { action: "grant" | "revoke"; userId: string; key: string }
  | { action: "refund"; orderId: string }
  | { action: "settle"; orderId: string };

type ActionResponse = {
  action: string;
  apply: boolean;
  preview: any;
  can_apply?: boolean;
  blocked?: string;
  error?: string;
  result?: any;
};

const TITLE: Record<string, string> = {
  grant: "Cấp quyền",
  revoke: "Thu hồi quyền",
  refund: "Hoàn tiền (thu hồi quyền của đơn)",
  settle: "Cấp từ giao dịch (settle)",
};

/** Why an action cannot run, in words. Codes come from server/web3/shopAdminActions.js. */
const BLOCKED: Record<string, string> = {
  already_active: "Người chơi đang có quyền này rồi.",
  not_active: "Người chơi không có quyền này (hoặc đã bị thu hồi).",
  unknown_order: "Không có đơn này.",
  not_paid: "Đơn chưa được trả, không có gì để hoàn.",
  nothing_to_revoke: "Quyền của đơn này đã bị thu hồi hết rồi.",
  already_paid: "Đơn đã được trả và cấp quyền rồi.",
  shop_disabled: "Cửa hàng đang tắt ở neon server, không đọc được chain.",
  chain_error: "Không đọc được giao dịch trên chain. Thử lại sau.",
  chain_mismatch: "Giao dịch không khớp đơn. Kiểm tra trên explorer; nếu người chơi đúng là đã trả thì cấp tay bằng \"Cấp quyền\".",
  tx_pending: "Giao dịch chưa đủ xác nhận. Đợi vài phút rồi thử lại.",
  tx_failed: "Giao dịch lỗi hoặc không phải giao dịch mua của cửa hàng.",
  bad_reason: "Lý do cần 3–300 ký tự.",
  bad_tx: "Tx hash phải là 0x + 64 ký tự hex.",
  bad_origin: "Neon server không nhận thao tác từ trang này (origin không được phép).",
  forbidden: "Bạn không còn quyền admin.",
};

const reasonText = (code: string) => BLOCKED[code] ?? `Không làm được (${code}).`;
const HASH_RE = /^0x[0-9a-fA-F]{64}$/;

function line(label: string, value: string, cls = "") {
  const row = el("div", "flex flex-wrap justify-between gap-x-4");
  row.append(el("dt", "text-neutral-400", label), el("dd", `break-all text-right ${cls}`, value));
  return row;
}

function warn(text: string) {
  return el("p", "rounded border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-amber-100", `⚠ ${text}`);
}

function renderPreview(action: string, p: any): HTMLElement[] {
  const out: HTMLElement[] = [];
  const dl = el("dl", "space-y-1");
  if (action === "grant" || action === "revoke") {
    dl.append(line("Người chơi", p.userId, "font-mono"), line("Mục quyền", p.key, "font-mono"));
    dl.append(
      line(
        "Hiện tại",
        p.current ? `${p.current.active ? "đang có" : "đã thu hồi"} (${p.current.source}, cấp ${vnTime(p.current.granted_at)})` : "chưa từng có",
      ),
    );
    const f = p.footprint;
    dl.append(line("Neon biết gì", `${f.wallets} ví, ${f.runs} trận, ${f.orders} đơn, ${f.entitlements} quyền`));
    out.push(dl);
    if (action === "grant" && p.unknown_user) out.push(warn("Neon chưa thấy dấu vết nào của userId này. Kiểm tra lại có gõ nhầm không."));
    return out;
  }
  const o = p.order;
  if (o) {
    dl.append(
      line("Đơn", short(o.order_id, 10), "font-mono"),
      line("SKU", o.sku, "font-mono"),
      line("Người mua", o.gift_to ? `${o.buyer} → quà cho ${o.gift_to}` : o.buyer, "font-mono"),
      line("Giá", `${usd(o.usd_cents)} · ${ron(o.price_wei)} RON`),
      line("Ví trả", o.wallet, "font-mono"),
      line("Trạng thái", o.status),
    );
  }
  if (action === "refund" && o) {
    dl.append(
      line("Thu hồi của", p.target_user_id, "font-mono"),
      line("Mục sẽ thu hồi", p.revoke.length ? p.revoke.join(", ") : "(không còn gì)", "font-mono"),
      line("Đã trả cách đây", p.hours_since_paid === null ? "—" : `${p.hours_since_paid} giờ`),
    );
    out.push(dl);
    out.push(
      warn(
        `Gửi ${ron(p.refund_wei)} RON từ ví treasury về ${p.refund_to_wallet} bằng Ronin Wallet TRƯỚC, rồi dán tx hoàn tiền vào ô bên dưới. Contract không giữ tiền nên không hoàn qua contract được.`,
      ),
    );
    if (p.outside_refund_window) out.push(warn("Đơn đã trả hơn 24 giờ: ngoài thời hạn hoàn tiền theo điều khoản. Ghi rõ lý do ngoại lệ."));
    return out;
  }
  if (action === "settle" && o) {
    dl.append(line("Sẽ cấp", (p.grants || []).join(", ") || "—", "font-mono"));
    out.push(dl);
    if (p.chain) {
      const c = p.chain;
      const m = c.matches || {};
      const mark = (ok: boolean) => (ok ? "✓ khớp" : "✗ KHÔNG khớp");
      const chainDl = el("dl", "space-y-1 rounded border border-white/10 p-3");
      chainDl.append(el("p", "mb-1 font-semibold", `Trên chain: ${c.status}`));
      if (c.status === "confirmed") {
        chainDl.append(
          line("Mã đơn", mark(m.order), m.order ? "text-emerald-300" : "text-amber-300"),
          line("Ví mua", `${c.buyer} · ${mark(m.buyer)}`, m.buyer ? "text-emerald-300" : "text-amber-300"),
          line("SKU id", `${c.skuId} · ${mark(m.sku)}`, m.sku ? "text-emerald-300" : "text-amber-300"),
          line("Giá (wei)", `${c.price} · ${mark(m.price)}`, m.price ? "text-emerald-300" : "text-amber-300"),
        );
      } else if (c.message) {
        chainDl.append(el("p", "text-neutral-400", c.message));
      }
      out.push(chainDl);
    }
    return out;
  }
  out.push(dl);
  return out;
}

/**
 * Builds the dialog once. `open(input, onDone)` shows it for one action; `onDone` runs after a successful apply.
 */
export function createActionDialog() {
  const dialog = el("dialog", "w-[min(36rem,calc(100vw-2rem))] rounded-lg border border-white/10 bg-neutral-900 p-0 text-sm text-neutral-100 backdrop:bg-black/60") as HTMLDialogElement;
  const form = el("form", "space-y-4 p-5") as HTMLFormElement;
  const title = el("h2", "text-lg font-semibold");
  const txWrap = el("label", "block space-y-1");
  const txLabel = el("span", "text-neutral-400");
  const txInput = el("input", "w-full rounded border border-white/10 bg-neutral-950 px-2 py-1 font-mono text-xs") as HTMLInputElement;
  txInput.placeholder = "0x…";
  txInput.maxLength = 66;
  const previewBtn = el("button", "rounded bg-white/10 px-3 py-1 hover:bg-white/20", "Xem trước") as HTMLButtonElement;
  previewBtn.type = "button";
  txWrap.append(txLabel, txInput);
  const previewBox = el("div", "space-y-3");
  const reasonWrap = el("label", "block space-y-1");
  const reason = el("textarea", "h-20 w-full rounded border border-white/10 bg-neutral-950 px-2 py-1") as HTMLTextAreaElement;
  reason.maxLength = 300;
  reason.placeholder = "Lý do (bắt buộc, ghi vào nhật ký)";
  reasonWrap.append(el("span", "text-neutral-400", "Lý do"), reason);
  const confirmWrap = el("label", "flex items-start gap-2");
  const confirm = el("input", "mt-0.5") as HTMLInputElement;
  confirm.type = "checkbox";
  const confirmText = el("span", "");
  confirmWrap.append(confirm, confirmText);
  const status = el("p", "text-neutral-400");
  const buttons = el("div", "flex justify-end gap-2");
  const cancel = el("button", "rounded px-3 py-1 hover:bg-white/10", "Huỷ") as HTMLButtonElement;
  cancel.type = "button";
  const apply = el("button", "rounded bg-pink-600 px-3 py-1 font-semibold text-white hover:bg-pink-500 disabled:cursor-not-allowed disabled:opacity-40", "Áp dụng") as HTMLButtonElement;
  apply.type = "submit";
  buttons.append(cancel, apply);
  form.append(title, txWrap, previewBtn, previewBox, reasonWrap, confirmWrap, status, buttons);
  dialog.append(form);
  document.body.append(dialog);

  let current: ActionInput | null = null;
  let canApply = false;
  let busy = false;
  let done: (() => void) | null = null;
  let req = 0;

  const extra = () => {
    const v = txInput.value.trim();
    if (current?.action === "settle") return { txHash: v };
    if (current?.action === "refund" && v) return { refundTx: v };
    return {};
  };

  function sync() {
    const r = reason.value.trim().length;
    apply.disabled = busy || !canApply || !confirm.checked || r < 3;
  }

  async function post(applyNow: boolean) {
    return neonAdminFetch<ActionResponse>("/api/admin/shop/action", {
      method: "POST",
      body: JSON.stringify({ ...current, ...extra(), apply: applyNow, ...(applyNow ? { reason: reason.value.trim() } : {}) }),
    });
  }

  async function loadPreview() {
    if (!current) return;
    if (current.action === "settle" && !HASH_RE.test(txInput.value.trim())) {
      status.textContent = "Dán tx hash người chơi gửi (0x + 64 ký tự hex) rồi bấm Xem trước.";
      return;
    }
    const id = ++req;
    canApply = false;
    sync();
    status.textContent = "Đang xem trước…";
    previewBox.replaceChildren();
    try {
      const r = await post(false);
      if (id !== req) return;
      previewBox.replaceChildren(...renderPreview(current.action, r.preview));
      canApply = !!r.can_apply;
      status.textContent = r.can_apply ? "" : reasonText(r.blocked || "");
      status.className = r.can_apply ? "text-neutral-400" : "text-amber-300";
    } catch (err) {
      if (id !== req) return;
      const e = err as AdminApiError;
      status.textContent = e.status ? reasonText(e.message) : "Không kết nối được neon server.";
      status.className = "text-amber-300";
    }
    sync();
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (apply.disabled || !current) return;
    busy = true;
    sync();
    status.className = "text-neutral-400";
    status.textContent = "Đang áp dụng…";
    try {
      await post(true);
      dialog.close();
      done?.();
    } catch (err) {
      const e = err as AdminApiError;
      status.textContent = e.status ? reasonText(e.message) : "Không kết nối được neon server. Chưa chắc đã ghi: xem nhật ký trước khi thử lại.";
      status.className = "text-amber-300";
      canApply = false;
    } finally {
      busy = false;
      sync();
    }
  });
  reason.addEventListener("input", sync);
  confirm.addEventListener("change", sync);
  cancel.addEventListener("click", () => dialog.close());
  previewBtn.addEventListener("click", loadPreview);
  txInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && current?.action === "settle") {
      e.preventDefault();
      loadPreview();
    }
  });

  function open(input: ActionInput, onDone: () => void) {
    current = input;
    done = onDone;
    canApply = false;
    busy = false;
    title.textContent = TITLE[input.action];
    reason.value = "";
    confirm.checked = false;
    txInput.value = "";
    status.textContent = "";
    status.className = "text-neutral-400";
    previewBox.replaceChildren();
    const isSettle = input.action === "settle";
    txWrap.hidden = !(isSettle || input.action === "refund");
    previewBtn.hidden = !isSettle;
    txLabel.textContent = isSettle ? "Tx hash giao dịch mua (người chơi gửi)" : "Tx hoàn tiền từ ví treasury (nên có)";
    confirmText.textContent =
      input.action === "refund"
        ? "Tôi đã chuyển RON hoàn về ví người chơi (hoặc ghi rõ lý do không hoàn)."
        : "Tôi đã kiểm tra thông tin ở trên.";
    sync();
    dialog.showModal();
    if (isSettle) {
      status.textContent = "Dán tx hash người chơi gửi rồi bấm Xem trước.";
      txInput.focus();
    } else {
      loadPreview();
    }
  }

  return { open };
}
