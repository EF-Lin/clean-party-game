import { useEffect, useState } from "react";
import { io, type Socket } from "socket.io-client";
import type { HelloPayload, Role } from "../../shared/types.ts";

export type ConnStatus = "connecting" | "online" | "offline";

/**
 * 連到伺服器。Socket.IO 會自動重連；
 * 重連後伺服器會重送完整狀態，前端不依賴漏掉的訊息。
 */
export function useConnection(role: Role, extraAuth: Record<string, string> = {}) {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [status, setStatus] = useState<ConnStatus>("connecting");
  const [hello, setHello] = useState<HelloPayload | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const authKey = JSON.stringify(extraAuth);

  useEffect(() => {
    const s = io({
      auth: { role, ...extraAuth },
      reconnectionDelay: 500,
      reconnectionDelayMax: 3000,
    });
    s.on("connect", () => setStatus("online"));
    s.on("disconnect", () => setStatus("offline"));
    s.io.on("reconnect_attempt", () => setStatus("connecting"));
    s.on("hello", (h: HelloPayload) => setHello(h));
    s.on("auth:error", (msg: string) => setAuthError(msg));
    setSocket(s);
    return () => {
      s.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role, authKey]);

  return { socket, status, hello, authError };
}
