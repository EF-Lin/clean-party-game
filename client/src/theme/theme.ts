import { useEffect, useSyncExternalStore } from "react";

/**
 * 主題開關：整個網站用哪一套風格，寫在 <html data-theme="geology | christmas">。
 *
 * - geology   地質探勘：深成岩配色、岩層背景、老胡戴安全帽（預設）
 * - christmas 地質知識王：聖誕配色（酒紅、墨綠、針織紋）、投影大廳的聖誕插畫、老胡戴聖誕帽
 *
 * 決定順序：
 * 1. 網址的 ?theme=geology 或 ?theme=christmas（任何畫面都可以用，測試時方便）。
 * 2. 之後伺服器會送「目前階段」，由畫面呼叫 setTheme() 跟著切換。
 * 3. 都沒有就用 DEFAULT_THEME。
 *
 * CSS 用 :root[data-theme="christmas"] 寫各主題不同的地方（配色在 tokens.css，
 * 只屬於某主題的裝飾在 themes.css）。程式裡用 currentTheme() 或 useTheme() 判斷。
 */
export type Theme = "geology" | "christmas";
export const THEMES: { id: Theme; name: string }[] = [
  { id: "geology", name: "地質探勘" },
  { id: "christmas", name: "地質知識王（聖誕）" },
];
export const DEFAULT_THEME: Theme = "geology";

const listeners = new Set<() => void>();

function isTheme(v: unknown): v is Theme {
  return THEMES.some((t) => t.id === v);
}

/** 網址指定的主題（沒指定就是 null） */
export function themeFromUrl(): Theme | null {
  const v = new URLSearchParams(window.location.search).get("theme");
  return isTheme(v) ? v : null;
}

/** 開頁時呼叫一次 */
export function initTheme() {
  document.documentElement.dataset.theme = themeFromUrl() ?? DEFAULT_THEME;
}

/** 目前的主題 */
export function currentTheme(): Theme {
  const v = document.documentElement.dataset.theme;
  return isTheme(v) ? v : DEFAULT_THEME;
}

/** 換主題；網址有指定 ?theme= 時以網址為準（方便測試），除非 force */
export function setTheme(theme: Theme, { force = false } = {}) {
  if (!force && themeFromUrl()) return;
  if (theme === currentTheme()) return;
  document.documentElement.dataset.theme = theme;
  listeners.forEach((fn) => fn());
}

/** 主題換了就呼叫 fn；回傳取消訂閱的函式 */
export function onThemeChange(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** 遊戲階段對應的主題：知識王用聖誕，地質探勘用地質 */
export function themeForStage(stage: "quiz" | "explore"): Theme {
  return stage === "quiz" ? "christmas" : "geology";
}

/** 投影、手機用：跟著伺服器送來的「目前階段」切換主題（網址有 ?theme= 時以網址為準） */
export function useStageTheme(stage: "quiz" | "explore" | undefined) {
  useEffect(() => {
    if (stage) setTheme(themeForStage(stage));
  }, [stage]);
}

/** React 元件用：主題換了會自動重新畫 */
export function useTheme(): Theme {
  return useSyncExternalStore(onThemeChange, currentTheme);
}
