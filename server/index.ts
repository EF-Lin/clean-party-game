import "dotenv/config";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import express from "express";
import { Server, type Socket } from "socket.io";
import { SERVER_PORT } from "../shared/config.ts";
import type { Role } from "../shared/types.ts";
import {
  ADMIN_ALLOW_REMOTE,
  ADMIN_LAN_OPEN,
  DEFAULT_ADMIN_PASSWORD,
  FORBIDDEN_ERROR,
  adminAllowed,
  pathAllowed,
} from "./access.ts";
import { Game, type ActionResult } from "./game.ts";
import { CLIENT_DIST } from "./paths.ts";
import { IMAGES_DIR, loadQuestions, saveImage } from "./questions.ts";
import { loadQuiz } from "./quiz.ts";
import { loadRoster } from "./roster.ts";
import { flush } from "./store.ts";
import { startTunnel } from "./tunnel.ts";

// 不用通用的 PORT：開發工具常會設定它，造成前後端撞埠號
const PORT = Number(process.env.GAME_PORT) || SERVER_PORT;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || DEFAULT_ADMIN_PASSWORD;
const PUBLIC_URL = process.env.PUBLIC_URL || null;
/** `npm run event`（或 TUNNEL=1）：伺服器自己開 Cloudflare tunnel、自動抓網址 */
const AUTO_TUNNEL = process.argv.includes("--tunnel") || process.env.TUNNEL === "1";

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
  else socket.emit("state", game.playerView(socket.data.token));
}

function broadcast() {
  io.to("screen").emit("state", game.screenView());
  io.to("admin").emit("state", game.adminView());
  for (const socket of io.sockets.sockets.values()) {
    if (socket.data.role === "player") sendState(socket);
  }
}

const roster = loadRoster();
const game = new Game(roster.players, loadQuestions(), loadQuiz(), scheduleBroadcast);
game.rosterSkipped = roster.skipped;
game.join = { publicUrl: PUBLIC_URL, lanIp: findLanIp(), tunnel: "off" };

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

// 管理畫面、管理 API 只給本機和同一個區域網路用，樣式預覽頁只給本機用；
// 從外網只能開玩家畫面和投影畫面（規則在 access.ts）
app.use((req, res, next) => {
  if (!pathAllowed(req.path, req)) {
    res.status(403).type("text/plain; charset=utf-8").send(FORBIDDEN_ERROR);
    return;
  }
  next();
});

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, serverTime: Date.now() });
});

// 題目照片（data/images/）。檔名每次上傳都不同，可以放心快取
app.use("/images", express.static(IMAGES_DIR, { maxAge: "1d" }));

// 管理員上傳題目照片：body 直接是圖片檔，密碼放在 x-admin-password 標頭
app.post(
  "/api/admin/images",
  express.raw({ type: ["image/jpeg", "image/png", "image/webp"], limit: "15mb" }),
  (req, res) => {
    if (req.get("x-admin-password") !== ADMIN_PASSWORD) {
      res.status(401).json({ ok: false, error: "密碼錯誤" });
      return;
    }
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
      res.status(400).json({ ok: false, error: "只接受 JPG、PNG、WebP 照片" });
      return;
    }
    try {
      const image = saveImage(req.body, req.get("content-type") ?? "");
      res.json({ ok: true, image });
    } catch (err) {
      res.status(400).json({ ok: false, error: (err as Error).message });
    }
  },
);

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

/** 冰封中不能用的管理員動作：會推進流程、跳題、插播或改分數的 */
const FROZEN_BLOCKED = new Set([
  "advance",
  "lock",
  "skip",
  "reset",
  "toggleVoid",
  "redraw",
  "adjust",
  "boardAnswer",
  "quizRepick",
  "quizNominate",
  "quizJudge",
  "jumpTo",
  "startInterlude",
  "endInterlude",
  "undo",
]);

io.on("connection", (socket) => {
  const auth = socket.handshake.auth ?? {};
  const role = auth.role as Role | undefined;

  if (role === "admin" && !adminAllowed(socket.request)) {
    socket.emit("auth:error", FORBIDDEN_ERROR);
    socket.disconnect(true);
    return;
  }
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

  if (role === "screen") {
    // 管理畫面要顯示投影是否連上
    game.setScreens(io.sockets.adapter.rooms.get("screen")?.size ?? 0);
    socket.on("disconnect", () => game.setScreens(io.sockets.adapter.rooms.get("screen")?.size ?? 0));
  }

  if (role === "player") {
    // 玩家身分一律用裝置 token 查；被剔除或解除綁定後，這支手機自然回到選人畫面
    const token = typeof auth.token === "string" ? auth.token.slice(0, 100) : "";
    socket.data.token = token;
    game.connect(token);

    socket.on("player:claim", (playerId: unknown, ack: unknown) => {
      safeAck(ack)(game.claim(token, playerId));
    });

    socket.on("player:submit", (payload: unknown, ack: unknown) => {
      const { qIndex, point } = (payload ?? {}) as { qIndex?: unknown; point?: unknown };
      safeAck(ack)(game.submit(token, qIndex, point));
    });

    socket.on("disconnect", () => game.disconnect(token));
  }

  if (role === "admin") {
    type Args = Record<string, unknown>;
    const actions: Record<string, (a: Args) => ActionResult> = {
      advance: (a) => game.advance(a.expect),
      freeze: () => game.freeze(),
      unfreeze: () => game.unfreeze(),
      lock: () => game.lock(),
      skip: () => game.skip(),
      reset: () => game.resetGame(),
      toggleVoid: (a) => game.toggleVoid(a.qIndex),
      redraw: (a) => game.redraw(a.group),
      kick: (a) => game.kick(a.playerId),
      unkick: (a) => game.unkick(a.playerId),
      unbind: (a) => game.unbind(a.playerId),
      setGroup: (a) => game.setGroup(a.playerId, a.group),
      addPlayer: (a) => game.addPlayer(a.name, a.group),
      adjust: (a) => game.adjust(a.group, a.delta),
      setPlan: (a) => game.setPlan(a.plan),
      setBoardMode: (a) => game.setBoardMode(a.on),
      boardAnswer: (a) => game.boardAnswer(a.group, a.point),
      saveQuestion: (a) => game.saveQuestion(a.question),
      deleteQuestion: (a) => game.deleteQuestion(a.id),
      setQuizPlan: (a) => game.setQuizPlan(a.plan),
      setQuizTopics: (a) => game.setQuizTopics(a.topics),
      setQuizPick: (a) => game.setQuizPick(a.pick),
      quizRepick: () => game.quizRepick(),
      reorderUpcoming: (a) => game.reorderUpcoming(a.stage, a.ids),
      setOmitted: (a) => game.setOmitted(a.key, a.on),
      removeFromGame: (a) => game.removeFromGame(a.key),
      jumpTo: (a) => game.jumpTo(a.key, a.expect),
      setBreakAt: (a) => game.setBreakAt(a.key ?? null),
      startInterlude: (a) => game.startInterlude(a.kind),
      setStarSeconds: (a) => game.setStarSeconds(a.sec),
      endInterlude: () => game.endInterlude(),
      undo: (a) => game.undo(a.expect),
      quizNominate: (a) => game.quizNominate(a.group, a.player ?? null),
      quizJudge: (a) => game.quizJudge(a.group, "credit" in a ? a.credit : a.correct),
      saveQuiz: (a) => game.saveQuiz(a.question),
      deleteQuiz: (a) => game.deleteQuiz(a.id),
    };
    socket.on("admin:action", (name: unknown, args: unknown, ack: unknown) => {
      const reply = safeAck(ack);
      const fn = actions[String(name)];
      const a = args && typeof args === "object" ? (args as Args) : {};
      // 冰封中只能解除冰封、排時間軸、管理玩家和題庫；會推進流程或改分數的動作一律擋下
      if (game.frozen && FROZEN_BLOCKED.has(String(name))) {
        reply({ ok: false, error: "冰封中，請先解除冰封" });
        return;
      }
      reply(fn ? fn(a) : { ok: false, error: "未知的指令" });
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
  console.log(`[伺服器] 管理畫面：http://localhost:${PORT}/admin${ADMIN_ALLOW_REMOTE ? "（ADMIN_ALLOW_REMOTE=1：外網也能開）" : ""}`);
  if (game.join.lanIp) {
    console.log(
      ADMIN_LAN_OPEN
        ? `[伺服器] 管理畫面（同一個網路的裝置）：http://${game.join.lanIp}:${PORT}/admin`
        : "[伺服器] 管理員密碼還是預設值，管理畫面只有這台電腦能開；在 .env 改 ADMIN_PASSWORD 後，同一個網路的裝置才能開",
    );
  }
  if (AUTO_TUNNEL && PUBLIC_URL) {
    console.log(`[tunnel] 已用 PUBLIC_URL 指定網址（${PUBLIC_URL}），不自動開 tunnel`);
  } else if (AUTO_TUNNEL) {
    startTunnel(PORT, (tunnel, url) => {
      game.join = { ...game.join, tunnel, publicUrl: url };
      scheduleBroadcast();
    });
  }
});
