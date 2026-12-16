// 先讀 .env：server/access.ts 載入時要讀 ADMIN_ALLOW_REMOTE
import "dotenv/config";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { SERVER_PORT as DEFAULT_PORT } from "./shared/config.ts";
import { LOCAL_ONLY_ERROR, adminAllowed, isLocalOnlyPath } from "./server/access.ts";

const SERVER_PORT = Number(process.env.GAME_PORT) || DEFAULT_PORT;

/**
 * 開發模式也跟正式版一樣：管理畫面、樣式預覽頁只給本機開（規則在 server/access.ts）。
 * 開發伺服器開放區網連線（host: true），所以區網裡的手機只能開玩家畫面和投影畫面。
 */
function localOnlyPages(): Plugin {
  return {
    name: "local-only-pages",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const pathname = new URL(req.url ?? "/", "http://localhost").pathname;
        if (isLocalOnlyPath(pathname) && !adminAllowed(req)) {
          res.statusCode = 403;
          res.setHeader("content-type", "text/plain; charset=utf-8");
          res.end(LOCAL_ONLY_ERROR);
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
  plugins: [localOnlyPages(), react()],
  server: {
    port: 5173,
    host: true,
    proxy: {
      // xfwd：加上 x-forwarded-for，伺服器才分得出「本機」和「區網裡的手機」（管理畫面只給本機開）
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
