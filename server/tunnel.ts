import { spawn, type ChildProcess } from "node:child_process";
import net from "node:net";
import type { TunnelStatus } from "../shared/types.ts";

/**
 * 自動開 Cloudflare quick tunnel，抓到公開網址就回報。
 *
 * - 執行 `cloudflared tunnel --url http://localhost:<port>`，從它的輸出找 `https://….trycloudflare.com`。
 * - 網址出現、而且連線註冊成功（"Registered tunnel connection"）後，再從外面實際連一次（probe），連得上才算可以用，
 *   避免 QR code 指到還連不上的網址（Cloudflare 可能註冊成功卻沒有建立 DNS 紀錄）。連不上會一直重試，通了就自動換上。
 * - cloudflared 意外結束時自動重開（重開後網址會換，QR code 會跟著更新）。
 * - 電腦沒裝 cloudflared 時只印出安裝方式，不重試；玩家改用區域網路 IP 連線。
 */

const URL_PATTERN = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/;
const READY_PATTERN = /Registered tunnel connection/;
/** 重開的等待時間（毫秒）：連續失敗時逐步拉長，最長 30 秒 */
const RETRY_MS = [2_000, 5_000, 10_000, 30_000];
/** 檢查對外網址：註冊後先等一下再連（太早查，「網址不存在」會被 DNS 快取約一分鐘） */
const PROBE_FIRST_MS = 3_000;
const PROBE_EVERY_MS = 5_000;
const PROBE_TIMEOUT_MS = 8_000;
/** 超過這個時間還連不上，就在管理畫面提醒（之後繼續重試） */
const UNREACHABLE_AFTER_MS = 45_000;

// 有些網路（例如手機熱點）只有 IPv6 或只有 IPv4 會通：每個位址多等一下再換下一個
net.setDefaultAutoSelectFamilyAttemptTimeout(2_000);

/** 從對外網址連回這台伺服器；確認是遊戲伺服器的回應，不是 Cloudflare 的錯誤頁 */
async function probe(url: string): Promise<boolean> {
  try {
    const res = await fetch(`${url}/api/health`, { cache: "no-store", signal: AbortSignal.timeout(PROBE_TIMEOUT_MS) });
    if (!res.ok) return false;
    return ((await res.json()) as { ok?: unknown }).ok === true;
  } catch {
    return false;
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function startTunnel(port: number, onChange: (status: TunnelStatus, url: string | null) => void) {
  let child: ChildProcess | null = null;
  let failures = 0;
  let stopped = false;

  function run() {
    let url: string | null = null;
    let ready = false;
    let buffer = "";
    onChange("starting", null);
    console.log("[tunnel] 啟動 cloudflared…");

    const proc = spawn("cloudflared", ["tunnel", "--no-autoupdate", "--url", `http://localhost:${port}`], {
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });
    child = proc;

    const onData = (chunk: Buffer) => {
      buffer = (buffer + chunk.toString()).slice(-4000);
      if (!url) url = buffer.match(URL_PATTERN)?.[0] ?? null;
      if (!ready && url && READY_PATTERN.test(buffer)) {
        ready = true;
        failures = 0;
        void waitUntilReachable(url);
      }
    };

    /** 連得上才公布網址；cloudflared 結束或重開後就不再檢查舊網址 */
    async function waitUntilReachable(publicUrl: string) {
      const active = () => !stopped && child === proc;
      const startedAt = Date.now();
      let warned = false;
      console.log(`[tunnel] 已註冊，確認網址連不連得上：${publicUrl}`);
      onChange("checking", null);
      await sleep(PROBE_FIRST_MS);
      while (active()) {
        const reachable = await probe(publicUrl);
        if (!active()) return;
        if (reachable) {
          console.log(`[tunnel] 對外網址：${publicUrl}`);
          onChange("up", publicUrl);
          return;
        }
        if (!warned && Date.now() - startedAt >= UNREACHABLE_AFTER_MS) {
          warned = true;
          console.log(`[tunnel] 網址還連不上，會繼續重試：${publicUrl}`);
          onChange("unreachable", null);
        }
        await sleep(PROBE_EVERY_MS);
      }
    }
    proc.stdout?.on("data", onData);
    proc.stderr?.on("data", onData);

    proc.on("error", (err: NodeJS.ErrnoException) => {
      if (err.code === "ENOENT") {
        stopped = true;
        console.log("[tunnel] 找不到 cloudflared。安裝：winget install --id Cloudflare.cloudflared（裝完重開終端機）");
        onChange("missing", null);
        return;
      }
      console.log(`[tunnel] cloudflared 無法啟動：${err.message}`);
    });

    proc.on("exit", (code) => {
      if (child === proc) child = null;
      if (stopped) return;
      const wait = RETRY_MS[Math.min(failures, RETRY_MS.length - 1)];
      failures++;
      console.log(`[tunnel] cloudflared 結束（代碼 ${code}），${wait / 1000} 秒後重開，網址會換新`);
      onChange("down", null);
      setTimeout(() => {
        if (!stopped) run();
      }, wait);
    });
  }

  run();

  // 伺服器結束時一起關掉 cloudflared
  const stop = () => {
    stopped = true;
    child?.kill();
  };
  process.on("exit", stop);
  return stop;
}
