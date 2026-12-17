/**
 * 動態效果總開關：決定要不要播放動畫，寫在 <html data-motion="full | reduce">。
 *
 * 決定順序：
 * 1. 網址的 ?motion=full 或 ?motion=reduce 最優先（任何畫面都可以用）。
 * 2. 投影（/screen）與樣式預覽頁預設一律播放：晚會現場的電腦常為了效能關掉系統動畫，
 *    但抽人動畫是節目的一部分，一定要播。
 * 3. 玩家與管理畫面跟著系統的「減少動態效果」設定，設定改了會立刻跟著變。
 *
 * CSS 用 :root[data-motion="reduce"] 處理（見 base.css）；
 * 程式裡的動畫（例如抽籤動畫）呼叫 motionMode() 判斷。
 */
export type MotionMode = "full" | "reduce";
export type Surface = "player" | "screen" | "admin" | "styleguide";

function fromUrl(): MotionMode | null {
  const v = new URLSearchParams(window.location.search).get("motion");
  return v === "full" || v === "reduce" ? v : null;
}

export function initMotion(surface: Surface) {
  const root = document.documentElement;
  const forced = fromUrl();
  if (forced) {
    root.dataset.motion = forced;
    return;
  }
  if (surface === "screen" || surface === "styleguide") {
    root.dataset.motion = "full";
    return;
  }
  const query = window.matchMedia("(prefers-reduced-motion: reduce)");
  const apply = () => {
    root.dataset.motion = query.matches ? "reduce" : "full";
  };
  apply();
  query.addEventListener("change", apply);
}

/** 目前要不要播動畫（還沒呼叫 initMotion 時視為播放） */
export function motionMode(): MotionMode {
  return document.documentElement.dataset.motion === "reduce" ? "reduce" : "full";
}
