import { useEffect, useState } from "react";
import type { ConnStatus } from "../connection.ts";

/** 斷線多久之後改成整面的大提示（毫秒） */
const OFFLINE_ALERT_MS = 5000;

/** 動畫是否被關掉（網址 `?motion=reduce`，由 `<html data-motion>` 決定） */
export function motionReduced() {
  return document.documentElement.dataset.motion === "reduce";
}

/**
 * 投影專用的斷線提示。
 * 投影用 localhost 開，斷線幾乎都是「筆電上的遊戲伺服器停了」，所以提示寫給主持人看。
 * - 剛斷線：畫面保留最後的狀態，右上角一個小角標（不推擠版面）。
 * - 斷線超過 5 秒：蓋上半透明遮罩＋大字說明。
 * - 重連後伺服器會送完整狀態，畫面自動恢復。
 */
export function ScreenOffline({ status, hasState }: { status: ConnStatus; hasState: boolean }) {
  const down = status !== "online";
  const [long, setLong] = useState(false);
  useEffect(() => {
    setLong(false);
    if (!down) return;
    const t = setTimeout(() => setLong(true), OFFLINE_ALERT_MS);
    return () => clearTimeout(t);
  }, [down]);

  if (!down) return null;

  // 第一次開啟、還沒收到任何狀態
  if (!hasState && !long) {
    return (
      <div className="screen-boot">
        <h1 className="title big">地質探勘</h1>
        <p>正在連線到遊戲伺服器…</p>
      </div>
    );
  }

  return (
    <>
      <div className="screen-reconnect" role="status">
        <span className="screen-reconnect-dot" aria-hidden="true" />
        重新連線中
      </div>
      {long && (
        <div className="screen-offline" role="alert">
          <h1 className="title big">連不上遊戲伺服器</h1>
          <p>請主持人檢查筆電上的伺服器視窗是否還開著</p>
          <p>伺服器恢復後，畫面會自動接回目前的進度</p>
        </div>
      )}
    </>
  );
}

