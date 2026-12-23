import { useCallback, useState } from "react";
import { GROUPS, type GroupId } from "../../../shared/config.ts";
import { SlotMachine } from "../screen/SlotMachine.tsx";
import { motionMode } from "../theme/motion.ts";

const demoOrder: GroupId[] = ["y1", "y3", "y2", "y5", "y4"];

export function SlotPreview() {
  const [count, setCount] = useState(2);
  const [run, setRun] = useState(0);
  const [active, setActive] = useState(false);
  const finish = useCallback(() => setActive(false), []);
  return <main className="slot-preview">
    <nav><a href="/styleguide">‹ 樣式預覽</a>　<a href="/styleguide?preview=study">‹ 聖誕研究室</a>　<a href="/styleguide?preview=crystal">雪克杯抽代表 ›</a></nav>
    <SlotMachine key={run} groups={run ? demoOrder.slice(0, count) : []} animate={run > 0}
      placeholderCount={count} onFinished={finish} />
    <div className="slot-controls">
      <label>預覽組數 <select value={count} disabled={active} onChange={event => {
        setCount(Number(event.target.value));
        setRun(0);
      }}>{GROUPS.map((group, i) => <option key={group.id} value={i+1}>{i+1} 組</option>)}</select></label>
      <button type="button" disabled={active} onClick={() => {
        setActive(motionMode() === "full");
        setRun(value => value + 1);
      }}>{run && !active ? "重播抽組" : "試播抽組"}</button>
    </div>
  </main>;
}
