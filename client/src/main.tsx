import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./theme/pixel.css";
import { PlayerApp } from "./player/PlayerApp.tsx";
import { ScreenApp } from "./screen/ScreenApp.tsx";
import { AdminApp } from "./admin/AdminApp.tsx";

// 三個畫面共用一個 App，依網址切換。三者彼此不互相連結。
function pickApp() {
  const p = window.location.pathname.replace(/\/+$/, "");
  if (p === "/screen") return <ScreenApp />;
  if (p === "/admin") return <AdminApp />;
  return <PlayerApp />;
}

createRoot(document.getElementById("root")!).render(<StrictMode>{pickApp()}</StrictMode>);
