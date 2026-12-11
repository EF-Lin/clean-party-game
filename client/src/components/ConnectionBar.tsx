import type { ConnStatus } from "../connection.ts";

const LABEL: Record<ConnStatus, string> = {
  online: "● 已連線",
  connecting: "● 重新連線中…",
  offline: "● 已斷線，正在重試…",
};

/** 畫面上方的連線狀態列 */
export function ConnectionBar({ status }: { status: ConnStatus }) {
  return <div className={`conn-bar conn-${status}`}>{LABEL[status]}</div>;
}
