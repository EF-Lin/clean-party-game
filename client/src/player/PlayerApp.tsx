import { useConnection } from "../connection.ts";
import { ConnectionBar } from "../components/ConnectionBar.tsx";

/** 玩家（手機）畫面 —— 骨架 */
export function PlayerApp() {
  const { status } = useConnection("player");
  return (
    <div className="page player">
      <ConnectionBar status={status} />
      <main className="center">
        <h1 className="title">系館猜猜樂</h1>
        <p>玩家畫面（施工中）</p>
      </main>
    </div>
  );
}
