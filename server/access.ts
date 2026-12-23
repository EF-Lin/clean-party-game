import type { IncomingMessage } from "node:http";
import { BlockList, isIPv4, isIPv6 } from "node:net";
import { networkInterfaces } from "node:os";

/**
 * 判斷一個連線從哪裡來，決定能不能開受限的頁面：
 * - 管理畫面、管理 API：這台電腦，以及和它同一個區域網路（同子網路）的裝置
 * - 樣式預覽頁：只有這台電腦
 * 外網（Cloudflare tunnel）一律不行。
 *
 * 只看來源 IP 不夠：Cloudflare tunnel 和開發用的 Vite 都是在本機轉送，
 * 所以伺服器看到的來源一律是 127.0.0.1。要再看轉送時加上的標頭：
 * - Cloudflare 一定會加 cf-connecting-ip / cf-ray → 從外網來的
 * - Vite（vite.config.ts 開了 xfwd）會加 x-forwarded-for → 裡面每一個位址都要符合
 *
 * 玩家可能和主持人連同一個 Wi-Fi，區網裡只靠管理員密碼把關，
 * 所以密碼還是預設值時不對區網開放。
 *
 * 緊急時可以在 .env 設定 ADMIN_ALLOW_REMOTE=1 關掉所有限制（外網也能開，樣式預覽頁一起解除）。
 */

const LOOPBACK = new Set(["127.0.0.1", "::1"]);
export const DEFAULT_ADMIN_PASSWORD = "admin";

export const ADMIN_ALLOW_REMOTE = process.env.ADMIN_ALLOW_REMOTE === "1";
/** 管理畫面是否對區域網路開放（有改過預設密碼才開） */
export const ADMIN_LAN_OPEN = (process.env.ADMIN_PASSWORD || DEFAULT_ADMIN_PASSWORD) !== DEFAULT_ADMIN_PASSWORD;

/** 去掉 IPv4 對應前綴（::ffff:）和 IPv6 的網卡編號（%12） */
const cleanIp = (ip: string) => ip.trim().replace(/^::ffff:(?=\d+\.)/i, "").replace(/%.*$/, "");

/** 直接來源加上轉送標頭裡的每一個位址都符合才算；經過 Cloudflare 的一律不算 */
function everyHop(req: IncomingMessage, ok: (ip: string) => boolean): boolean {
  const h = req.headers;
  if (h["cf-connecting-ip"] || h["cf-ray"] || h["cdn-loop"]) return false;
  const forwarded = h["x-forwarded-for"];
  const hops = forwarded ? (Array.isArray(forwarded) ? forwarded.join(",") : forwarded).split(",") : [];
  return [req.socket.remoteAddress ?? "", ...hops].map(cleanIp).every(ok);
}

/** 和這台電腦的任一張網卡在同一個子網路。每次重新讀網卡：活動中可能換 Wi-Fi */
function inLan(ip: string): boolean {
  const subnets = new BlockList();
  for (const list of Object.values(networkInterfaces())) {
    for (const a of list ?? []) {
      const prefix = Number(a.cidr?.split("/")[1]);
      if (!a.internal && prefix > 0) subnets.addSubnet(cleanIp(a.address), prefix, a.family === "IPv4" ? "ipv4" : "ipv6");
    }
  }
  if (isIPv4(ip)) return subnets.check(ip, "ipv4");
  return isIPv6(ip) && subnets.check(ip, "ipv6");
}

export function isLocalRequest(req: IncomingMessage): boolean {
  return everyHop(req, (ip) => LOOPBACK.has(ip));
}

/** 管理畫面、管理 API、管理員連線是否允許這個來源（密碼另外檢查） */
export function adminAllowed(req: IncomingMessage): boolean {
  if (ADMIN_ALLOW_REMOTE || isLocalRequest(req)) return true;
  return ADMIN_LAN_OPEN && everyHop(req, (ip) => LOOPBACK.has(ip) || inLan(ip));
}

/**
 * 被拒絕時顯示的訊息：故意寫成一般的網路錯誤，不透露「換到哪裡就能開」。
 * 主持人要知道原因的話，看 docs/SPEC.md 第 9 節或伺服器啟動時印出的管理畫面網址。
 */
export const FORBIDDEN_ERROR = "Error 403: Forbidden";

/**
 * 這個連線能不能開這個網址。玩家畫面 / 和投影畫面 /screen 對外開放，其他受限。
 * 正式版由 server/index.ts、開發模式由 vite.config.ts 用這個函式擋。
 */
export function pathAllowed(pathname: string, req: IncomingMessage): boolean {
  // 路由不分大小寫，這裡也不分，免得 /API/admin 繞過
  const p = pathname.toLowerCase().replace(/\/+$/, "");
  if (p === "/admin" || p.startsWith("/api/admin")) return adminAllowed(req);
  if (p === "/styleguide") return ADMIN_ALLOW_REMOTE || isLocalRequest(req);
  return true;
}
