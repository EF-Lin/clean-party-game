import { useEffect, useRef, useState } from "react";
import type { ConnStatus } from "../connection.ts";

const time = (t: number) => new Date(t).toLocaleTimeString("zh-TW", { hour12: false });

/**
 * 管理畫面上方的狀態列：跟伺服器的連線、投影是否連上。
 * （玩家用的 ConnectionBar 寫的是「你的身分會保留」，對主持人沒有意義，所以管理畫面自己做一條。）
 */
export function AdminConnBar({ status, screens }: { status: ConnStatus; screens: number }) {
  return (
    <div className={`conn-bar admin-conn conn-${status}`}>
      <span>{status === "online" ? "已連線" : "連線中斷"}</span>
      <span className={screens > 0 ? "conn-online" : "conn-offline"}>
        {screens > 0 ? `投影已連上${screens > 1 ? `（${screens} 個畫面）` : ""}` : "投影沒有連上"}
      </span>
    </div>
  );
}

/**
 * 斷線時蓋住整個管理畫面：畫面上的資料可能已經過時，連上之前所有按鈕都不能按。
 * 重新連上後短暫顯示「已重新連線」。
 */
export function OfflineVeil({ status, lastUpdate }: { status: ConnStatus; lastUpdate: number | null }) {
  const [justBack, setJustBack] = useState(false);
  const wasOffline = useRef(false);

  useEffect(() => {
    if (status !== "online") {
      wasOffline.current = true;
      setJustBack(false);
      return;
    }
    if (!wasOffline.current) return;
    wasOffline.current = false;
    setJustBack(true);
    const t = setTimeout(() => setJustBack(false), 3000);
    return () => clearTimeout(t);
  }, [status]);

  if (status === "online") {
    return justBack ? (
      <div className="admin-toast" role="status">
        已重新連線，畫面已更新
      </div>
    ) : null;
  }

  return (
    <div className="offline-veil" role="alertdialog" aria-modal="true" aria-labelledby="offline-title">
      <div className="panel offline-box">
        <h3 id="offline-title">和伺服器的連線中斷，正在重新連線…</h3>
        <p>
          連上之前所有按鈕都不能按。
          {lastUpdate !== null && <>畫面上的資料停在 {time(lastUpdate)}，可能不是最新的。</>}
        </p>
        <p className="hint">連上後會自動更新成最新狀態，不用重新整理。一直連不上的話，確認筆電上的伺服器視窗還開著。</p>
      </div>
    </div>
  );
}
