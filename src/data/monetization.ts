/**
 * Money settings for goriant.com (see MONETIZATION_TASKS.md).
 * Everything here is OFF while its value is empty: fill in an id/URL and rebuild to turn it on.
 */

/** Tips (T1.1). The Support box only shows the methods that are filled in, and hides itself when none are. */
export const support = {
  /** e.g. "https://ko-fi.com/goriant" */
  kofiUrl: "https://ko-fi.com/goriant",
  /** VietQR / bank transfer for Vietnamese fans. `qrImage` is a file in /public, e.g. "/images/support/vietqr.png". */
  vietqr: { qrImage: "", bank: "", account: "", holder: "" },
  /** MoMo phone number or payment link. */
  momo: "",
};

/** Google AdSense (T1.3). `client` is "ca-pub-…"; each slot id comes from AdSense → Ads → By ad unit. */
export const adsense = {
  client: "",
  slots: {
    /** Under the post body on every blog post. */
    article: "",
    /** Under the intro on each game detail page. */
    gamePage: "",
    /** Between rows of the games portal. */
    portal: "",
  },
  /**
   * T2.3: rewarded ads inside games on goriant.com (AdSense H5 game ads, needs its own approval).
   * Games read this through window.GORIANT_PORTAL; supporters never see ads.
   */
  inGame: false,
  /** Serve test ads in games (keep true until AdSense approves H5 game ads). */
  inGameTest: true,
};

/** Community links shown in the footer and on the Support page (T3.1). */
export const community = {
  /** Invite link, e.g. "https://discord.gg/xxxx". Devlogs are posted there by the DISCORD_WEBHOOK_URL secret. */
  discordUrl: "",
  /** Channel URL for devlog clips / Shorts (T3.6). */
  youtubeUrl: "https://www.youtube.com/@lucasaivibecoding",
};

export const supportConfigured = () =>
  !!(support.kofiUrl || support.vietqr.qrImage || support.vietqr.account || support.momo);
