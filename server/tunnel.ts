import { spawn, type ChildProcess } from "node:child_process";
import type { TunnelStatus } from "../shared/types.ts";

/**
 * 自動開 Cloudflare quick tunnel，抓到公開網址就回報。
 *
 * - 執行 `cloudflared tunnel --url http://localhost:<port>`，從它的輸出找 `https://….trycloudflare.com`。
 * - 網址出現、而且連線註冊成功（"Registered tunnel connection"）才算可以用，避免 QR code 指到還連不上的網址。
 * - cloudflared 意外結束時自動重開（重開後網址會換，QR code 會跟著更新）。
 * - 電腦沒裝 cloudflared 時只印出安裝方式，不重試；玩家改用區域網路 IP 連線。
 */

const URL_PATTERN = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/;
const READY_PATTERN = /Registered tunnel connection/;
/** 重開的等待時間（毫秒）：連續失敗時逐步拉長，最長 30 秒 */
const RETRY_MS = [2_000, 5_000, 10_000, 30_000];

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
        console.log(`[tunnel] 對外網址：${url}`);
        onChange("up", url);
      }
    };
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
