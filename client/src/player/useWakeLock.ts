import { useEffect } from "react";

/**
 * 螢幕常亮：遊戲進行中不讓手機自動鎖屏（鎖屏後系統常會切斷連線）。
 * 用瀏覽器的 Screen Wake Lock API；不支援的瀏覽器（較舊的 iPhone 等）就什麼都不做。
 * 切到別的 App 時系統會自動放掉，回到畫面時再重新申請。
 */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;

    const request = async () => {
      if (document.visibilityState !== "visible" || (lock && !lock.released)) return;
      try {
        const l = await navigator.wakeLock.request("screen");
        if (cancelled) l.release().catch(() => {});
        else lock = l;
      } catch {
        // 省電模式等原因被拒絕：不影響遊戲，略過
      }
    };

    request();
    document.addEventListener("visibilitychange", request);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", request);
      lock?.release().catch(() => {});
    };
  }, [active]);
}

/** 短振動（只有 Android 等支援的瀏覽器會震；iPhone 沒有這個功能，會直接略過） */
export function buzz(ms: number | number[] = 80) {
  try {
    navigator.vibrate?.(ms);
  } catch {
    // 有些瀏覽器在使用者還沒點過畫面時會拒絕，略過
  }
}
