// 先讀 .env：server/access.ts 載入時要讀 ADMIN_ALLOW_REMOTE、ADMIN_PASSWORD
import "dotenv/config";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { SERVER_PORT as DEFAULT_PORT } from "./shared/config.ts";
import { FORBIDDEN_ERROR, pathAllowed } from "./server/access.ts";

const SERVER_PORT = Number(process.env.GAME_PORT) || DEFAULT_PORT;

/**
 * 開發模式也跟正式版一樣：管理畫面只給本機和同一個區域網路開，
 * 樣式預覽頁只給本機開（規則在 server/access.ts）。
 */
function restrictedPages(): Plugin {
  return {
    name: "restricted-pages",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const pathname = new URL(req.url ?? "/", "http://localhost").pathname;
        if (!pathAllowed(pathname, req)) {
          res.statusCode = 403;
          res.setHeader("content-type", "text/plain; charset=utf-8");
          res.end(FORBIDDEN_ERROR);
          return;
        }
        next();
      });
    },
  };
}

// 前端開發伺服器：5173；後端：SERVER_PORT。
// 開發時把 Socket.IO 和 /api 轉到後端。
export default defineConfig({
  root: "client",
  plugins: [restrictedPages(), react()],
  server: {
    port: 5173,
    host: true,
    proxy: {
      // xfwd：加上 x-forwarded-for，伺服器才分得出連線真正的來源（本機、區網、外網）
      "/socket.io": { target: `http://localhost:${SERVER_PORT}`, ws: true, xfwd: true },
      "/api": { target: `http://localhost:${SERVER_PORT}`, xfwd: true },
      "/images": `http://localhost:${SERVER_PORT}`,
    },
  },
  build: {
    outDir: "../dist/client",
    emptyOutDir: true,
  },
});
