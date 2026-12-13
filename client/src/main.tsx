import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./theme/index.css";
import { initPixelSnap } from "./theme/pixelSnap.ts";
import { initMotion, type Surface } from "./theme/motion.ts";
import { initTheme } from "./theme/theme.ts";
import { initBackdrop } from "./theme/backdrop.ts";
import { PlayerApp } from "./player/PlayerApp.tsx";
import { ScreenApp } from "./screen/ScreenApp.tsx";
import { AdminApp } from "./admin/AdminApp.tsx";
import { StyleguideApp } from "./styleguide/StyleguideApp.tsx";

// 三個畫面共用一個 App，依網址切換。三者彼此不互相連結。
// /styleguide 是給美編看的樣式預覽頁（假資料，不連伺服器）。
function pickSurface(): Surface {
  const p = window.location.pathname.replace(/\/+$/, "");
  if (p === "/screen") return "screen";
  if (p === "/admin") return "admin";
  if (p === "/styleguide") return "styleguide";
  return "player";
}

const APPS: Record<Surface, () => React.ReactNode> = {
  player: () => <PlayerApp />,
  screen: () => <ScreenApp />,
  admin: () => <AdminApp />,
  styleguide: () => <StyleguideApp />,
};

const surface = pickSurface();
initPixelSnap();
initMotion(surface);
initTheme();
initBackdrop(surface);

createRoot(document.getElementById("root")!).render(<StrictMode>{APPS[surface]()}</StrictMode>);
