import "dotenv/config";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import express from "express";
import { Server, type Socket } from "socket.io";
import { SERVER_PORT } from "../shared/config.ts";
import type { Role } from "../shared/types.ts";
import { Game, type ActionResult } from "./game.ts";
import { CLIENT_DIST, DATA_DIR } from "./paths.ts";
import { loadQuestions } from "./questions.ts";
import { loadRoster } from "./roster.ts";
import { flush } from "./store.ts";

// 不用通用的 PORT：開發工具常會設定它，造成前後端撞埠號
const PORT = Number(process.env.GAME_PORT) || SERVER_PORT;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "admin";

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  // 場地網路不穩：放寬心跳逾時，避免短暫卡頓就被判定斷線
  pingInterval: 10_000,
  pingTimeout: 20_000,
});

// ───────── 狀態廣播 ─────────
// 狀態一變就把「完整快照」推給每個畫面（不送差異，斷線重連也不會漏）。
// 80 人同時作答時會連續觸發，所以合併成每 100ms 最多送一次。

let broadcastTimer: NodeJS.Timeout | null = null;
function scheduleBroadcast() {
  if (broadcastTimer) return;
  broadcastTimer = setTimeout(() => {
    broadcastTimer = null;
    broadcast();
  }, 100);
}

function sendState(socket: Socket) {
  const role = socket.data.role as Role;
  if (role === "screen") socket.emit("state", game.screenView());
  else if (role === "admin") socket.emit("state", game.adminView());
  else socket.emit("state", game.playerView(socket.data.playerId));
}

function broadcast() {
  io.to("screen").emit("state", game.screenView());
  io.to("admin").emit("state", game.adminView());
  for (const socket of io.sockets.sockets.values()) {
    if (socket.data.role === "player") sendState(socket);
  }
}

const game = new Game(loadRoster(), loadQuestions(), scheduleBroadcast);
game.join = { publicUrl: process.env.PUBLIC_URL || null, lanIp: findLanIp() };

/** 找出這台電腦在區域網路的 IPv4，給玩家用手機連 */
function findLanIp(): string | null {
  for (const list of Object.values(os.networkInterfaces())) {
    for (const ni of list ?? []) {
      if (ni.family === "IPv4" && !ni.internal) return ni.address;
    }
  }
  return null;
}

// ───────── HTTP ─────────

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, serverTime: Date.now() });
});

// 題目照片（data/images/）
app.use("/images", express.static(path.join(DATA_DIR, "images"), { maxAge: "1h" }));

// 正式版：提供建置好的前端，三個網址都回傳同一個 index.html
if (fs.existsSync(CLIENT_DIST)) {
  app.use(express.static(CLIENT_DIST));
  app.get(/^\/(?!api|socket\.io|images).*/, (_req, res) => {
    res.sendFile(path.join(CLIENT_DIST, "index.html"));
  });
}

// ───────── Socket ─────────

type Ack = (res: ActionResult) => void;
/** 包一層：前端沒帶 ack 也不會讓伺服器當掉 */
const safeAck = (ack: unknown): Ack => (typeof ack === "function" ? (ack as Ack) : () => {});

io.on("connection", (socket) => {
  const auth = socket.handshake.auth ?? {};
  const role = auth.role as Role | undefined;

  if (role === "admin" && auth.password !== ADMIN_PASSWORD) {
    socket.emit("auth:error", "密碼錯誤");
    socket.disconnect(true);
    return;
  }
  if (role !== "player" && role !== "screen" && role !== "admin") {
    socket.disconnect(true);
    return;
  }

  socket.data.role = role;
  socket.join(role);

  if (role === "player") {
    const token = typeof auth.token === "string" ? auth.token : "";
    socket.data.token = token;
    const me = game.playerByToken(token);
    if (me) {
      socket.data.playerId = me.id;
      game.setOnline(me.id, 1);
    }

    socket.on("player:claim", (playerId: unknown, ack: unknown) => {
      const reply = safeAck(ack);
      if (socket.data.playerId) return reply({ ok: false, error: "你已經選過名字了" });
      const res = game.claim(String(playerId), socket.data.token);
      if (res.ok && res.player) {
        socket.data.playerId = res.player.id;
        game.setOnline(res.player.id, 1);
      }
      reply(res.ok ? { ok: true } : res);
    });

    socket.on("player:submit", (payload: unknown, ack: unknown) => {
      const reply = safeAck(ack);
      const playerId = socket.data.playerId as string | undefined;
      if (!playerId) return reply({ ok: false, error: "請先選擇你的名字" });
      const { qIndex, point } = (payload ?? {}) as { qIndex?: unknown; point?: unknown };
      reply(game.submit(playerId, qIndex, point));
    });

    socket.on("disconnect", () => {
      if (socket.data.playerId) game.setOnline(socket.data.playerId, -1);
    });
  }

  if (role === "admin") {
    const actions: Record<string, (expect: unknown) => ActionResult> = {
      advance: (expect) => game.advance(expect),
      lock: () => game.lock(),
      reset: () => game.resetGame(),
    };
    socket.on("admin:action", (name: unknown, expect: unknown, ack: unknown) => {
      const reply = safeAck(ack);
      const fn = actions[String(name)];
      reply(fn ? fn(expect) : { ok: false, error: "未知的指令" });
    });
  }

  // 剛連上（或重連）：立刻送完整狀態
  sendState(socket);
});

// 關閉前把存檔寫完
for (const sig of ["SIGINT", "SIGTERM"] as const) {
  process.on(sig, () => {
    flush();
    process.exit(0);
  });
}

server.listen(PORT, () => {
  console.log(`[伺服器] http://localhost:${PORT}`);
  if (game.join.lanIp) console.log(`[伺服器] 區域網路 IP：${game.join.lanIp}`);
});
