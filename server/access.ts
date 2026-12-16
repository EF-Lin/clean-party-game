import type { IncomingMessage } from "node:http";

/**
 * 判斷一個連線是不是從這台電腦本身來的（管理畫面、樣式預覽頁只給本機開）。
 *
 * 只看來源 IP 不夠：Cloudflare tunnel 和開發用的 Vite 都是在本機轉送，
 * 所以伺服器看到的來源一律是 127.0.0.1。要再看轉送時加上的標頭：
 * - Cloudflare 一定會加 cf-connecting-ip / cf-ray → 從外網來的，不是本機
 * - Vite（vite.config.ts 開了 xfwd）會加 x-forwarded-for → 裡面每一個位址都要是本機
 *
 * 緊急時（例如筆電鍵盤壞了要改用手機主持）可以在 .env 設定 ADMIN_ALLOW_REMOTE=1 關掉這個限制
 * （管理畫面和樣式預覽頁一起解除）。
 */

const LOOPBACK = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);

export const ADMIN_ALLOW_REMOTE = process.env.ADMIN_ALLOW_REMOTE === "1";

export function isLocalRequest(req: IncomingMessage): boolean {
  if (!LOOPBACK.has(req.socket.remoteAddress ?? "")) return false;
  const h = req.headers;
  if (h["cf-connecting-ip"] || h["cf-ray"] || h["cdn-loop"]) return false;
  const forwarded = h["x-forwarded-for"];
  if (forwarded) {
    const list = (Array.isArray(forwarded) ? forwarded.join(",") : forwarded).split(",");
    if (!list.every((ip) => LOOPBACK.has(ip.trim()))) return false;
  }
  return true;
}

/** 本機限定的頁面（管理畫面、管理 API、樣式預覽頁）是否允許這個連線 */
export function adminAllowed(req: IncomingMessage): boolean {
  return ADMIN_ALLOW_REMOTE || isLocalRequest(req);
}

/**
 * 被拒絕時顯示的訊息：故意寫成一般的網路錯誤，不透露「換到哪台電腦就能開」。
 * 主持人要知道原因的話，看 docs/SPEC.md 第 9 節或伺服器啟動時印出的管理畫面網址。
 */
export const LOCAL_ONLY_ERROR = "Error 403: Forbidden";

/**
 * 這個網址是不是本機限定。
 * 從外網（和區網的其他裝置）只開放玩家畫面 / 和投影畫面 /screen。
 * 正式版由 server/index.ts、開發模式由 vite.config.ts 用這個函式擋。
 */
export function isLocalOnlyPath(pathname: string): boolean {
  if (pathname.startsWith("/api/admin")) return true;
  const p = pathname.replace(/\/+$/, "");
  return p === "/admin" || p === "/styleguide";
}
