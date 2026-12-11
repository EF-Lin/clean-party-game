import "dotenv/config";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import express from "express";
import { Server } from "socket.io";
import { SERVER_PORT } from "../shared/config.ts";
import type { HelloPayload, Role } from "../shared/types.ts";
import { CLIENT_DIST, DATA_DIR } from "./paths.ts";
import { loadRoster } from "./roster.ts";

// 不用通用的 PORT：開發工具常會設定它，造成前後端撞埠號
const PORT = Number(process.env.GAME_PORT) || SERVER_PORT;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "admin";

const roster = loadRoster();

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  // 場地網路不穩：放寬心跳逾時，避免短暫卡頓就被判定斷線
  pingInterval: 10_000,
  pingTimeout: 20_000,
});

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, serverTime: Date.now() });
});

// 題目照片（data/images/）
app.use("/images", express.static(path.join(DATA_DIR, "images")));

// 正式版：提供建置好的前端，三個網址都回傳同一個 index.html
if (fs.existsSync(CLIENT_DIST)) {
  app.use(express.static(CLIENT_DIST));
  app.get(/^\/(?!api|socket\.io|images).*/, (_req, res) => {
    res.sendFile(path.join(CLIENT_DIST, "index.html"));
  });
}

io.on("connection", (socket) => {
  const role = socket.handshake.auth?.role as Role | undefined;

  if (role === "admin" && socket.handshake.auth?.password !== ADMIN_PASSWORD) {
    socket.emit("auth:error", "密碼錯誤");
    socket.disconnect(true);
    return;
  }
  if (role !== "player" && role !== "screen" && role !== "admin") {
    socket.disconnect(true);
    return;
  }

  socket.join(role);
  const hello: HelloPayload = { role, serverTime: Date.now(), playerCount: roster.length };
  socket.emit("hello", hello);
});

server.listen(PORT, () => {
  console.log(`[伺服器] http://localhost:${PORT}`);
});
