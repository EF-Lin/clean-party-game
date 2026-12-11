import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { SERVER_PORT as DEFAULT_PORT } from "./shared/config.ts";

const SERVER_PORT = Number(process.env.GAME_PORT) || DEFAULT_PORT;

// 前端開發伺服器：5173；後端：SERVER_PORT。
// 開發時把 Socket.IO 和 /api 轉到後端。
export default defineConfig({
  root: "client",
  plugins: [react()],
  server: {
    port: 5173,
    host: true,
    proxy: {
      "/socket.io": { target: `http://localhost:${SERVER_PORT}`, ws: true },
      "/api": `http://localhost:${SERVER_PORT}`,
      "/images": `http://localhost:${SERVER_PORT}`,
    },
  },
  build: {
    outDir: "../dist/client",
    emptyOutDir: true,
  },
});
