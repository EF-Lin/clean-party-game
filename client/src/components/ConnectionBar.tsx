import type { ConnStatus } from "../connection.ts";

const LABEL: Record<ConnStatus, string> = {
  online: "● 已連線",
  connecting: "● 重新連線中…",
  offline: "● 網路中斷，正在重新連線…",
};

/**
 * 畫面上方的連線狀態列。
 * 斷線時多一行說明，讓玩家知道不用重新整理、身分和答案都會保留。
 */
export function ConnectionBar({ status }: { status: ConnStatus }) {
  return (
    <div className={`conn-bar conn-${status}`}>
      {LABEL[status]}
      {status !== "online" && <div className="conn-detail">你的身分和已點的位置都會保留，連上後會自動恢復</div>}
    </div>
  );
}
