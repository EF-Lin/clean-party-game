import { useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import type { CommonView, JoinInfo, Role } from "../../shared/types.ts";

export type ConnStatus = "connecting" | "online" | "offline";

/**
 * 連到伺服器並接收狀態快照。
 * Socket.IO 會自動重連；重連後伺服器會立刻重送完整狀態，前端不依賴漏掉的訊息。
 */
export function useGame<T extends CommonView>(role: Role, extraAuth: Record<string, string> = {}) {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [status, setStatus] = useState<ConnStatus>("connecting");
  const [state, setState] = useState<T | null>(null);
  const [snapshotConnection, setSnapshotConnection] = useState(0);
  const connectionNumber = useRef(0);
  const [authError, setAuthError] = useState<string | null>(null);
  /** 伺服器時間 − 本機時間（毫秒） */
  const [clockOffset, setClockOffset] = useState(0);
  const authKey = JSON.stringify(extraAuth);

  useEffect(() => {
    const s = io({
      auth: { role, ...extraAuth },
      reconnectionDelay: 500,
      reconnectionDelayMax: 3000,
    });
    s.on("connect", () => {
      connectionNumber.current++;
      setStatus("online");
    });
    s.on("disconnect", () => setStatus("offline"));
    s.io.on("reconnect_attempt", () => setStatus("connecting"));
    s.on("state", (v: T) => {
      setSnapshotConnection(connectionNumber.current);
      setClockOffset(v.serverNow - Date.now());
      setState(v);
    });
    s.on("auth:error", (msg: string) => setAuthError(msg));
    setSocket(s);

    // 手機鎖屏或切到別的 App 時連線常被系統切斷。
    // 回到畫面、或網路恢復時立刻重連，不用等自動重試的倒數。
    const wake = () => {
      if (document.visibilityState === "visible" && !s.connected) s.connect();
    };
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", wake);
    window.addEventListener("focus", wake);

    return () => {
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", wake);
      window.removeEventListener("focus", wake);
      s.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role, authKey]);

  return { socket, status, state, authError, clockOffset, snapshotConnection };
}

/** 剩餘秒數（以伺服器時間為準），每 200ms 更新 */
export function useCountdown(deadline: number | null, clockOffset: number): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (deadline === null) return;
    const t = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, [deadline]);
  if (deadline === null) return null;
  return Math.max(0, Math.ceil((deadline - (now + clockOffset)) / 1000));
}

/** 這台裝置的識別碼，存在 localStorage，用來在重連後找回身分 */
export function deviceToken(): string {
  const KEY = "device-token";
  let t = localStorage.getItem(KEY);
  if (!t) {
    t = crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    localStorage.setItem(KEY, t);
  }
  return t;
}

/** 玩家加入用的網址 */
export function joinUrl(join: JoinInfo): string {
  if (join.publicUrl) return join.publicUrl.replace(/\/+$/, "") + "/";
  const { protocol, port, hostname, origin } = window.location;
  const isLocal = hostname === "localhost" || hostname === "127.0.0.1";
  if (isLocal && join.lanIp) return `${protocol}//${join.lanIp}${port ? `:${port}` : ""}/`;
  return origin + "/";
}

/** 記住「元件是否還掛著」，非同步重試用 */
export function useMounted() {
  const ref = useRef(true);
  useEffect(() => {
    ref.current = true;
    return () => {
      ref.current = false;
    };
  }, []);
  return ref;
}
