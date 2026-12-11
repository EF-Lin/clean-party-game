import { useConnection } from "../connection.ts";
import { ConnectionBar } from "../components/ConnectionBar.tsx";

/** 投影畫面 —— 骨架 */
export function ScreenApp() {
  const { status, hello } = useConnection("screen");
  return (
    <div className="page screen">
      <ConnectionBar status={status} />
      <main className="center">
        <h1 className="title big">系館猜猜樂</h1>
        <p>投影畫面（施工中）</p>
        {hello && <p>名單人數：{hello.playerCount}</p>}
      </main>
    </div>
  );
}
