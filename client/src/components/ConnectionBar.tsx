import type { ConnStatus } from "../connection.ts";
import P from "../content/player.json";

const LABEL: Record<ConnStatus, string> = {
  online: P.connection.online,
  connecting: P.connection.connecting,
  offline: P.connection.offline,
};

const DEFAULT_DETAIL = P.connection.detail;

/**
 * 畫面上方的連線狀態列。
 * 斷線時多一行說明，讓玩家知道不用重新整理、身分和答案都會保留。
 * detail：斷線時的說明文字（選用）；不給就用預設的說明。玩家畫面會依目前在做什麼傳不同的說明。
 */
export function ConnectionBar({ status, detail }: { status: ConnStatus; detail?: string }) {
  return (
    <div className={`conn-bar conn-${status}`}>
      {LABEL[status]}
      {status !== "online" && <div className="conn-detail">{detail ?? DEFAULT_DETAIL}</div>}
    </div>
  );
}
