import { useState } from "react";
import { motionMode } from "../theme/motion.ts";
import { HandoffStage, useHandoff } from "../screen/Handoff.tsx";

export function HandoffPreview() {
  const [run, setRun] = useState(0);
  const [skip, setSkip] = useState(false);
  const scene = useHandoff(run, skip);
  const playing = run > 0 && scene !== "explore";
  return <main className="handoff-preview" data-reduced={motionMode() === "reduce"}>
    <nav><a href="/styleguide">‹ 樣式預覽</a>　<a href="/styleguide?preview=screen&phase=break">‹ 夜晚探勘營地</a>　<a href="/styleguide?preview=study">聖誕研究室 ›</a></nav>
    <HandoffStage key={run} scene={scene} />
    <div className="handoff-controls">
      <button type="button" disabled={playing} onClick={() => { setSkip(false); setRun(value => value + 1); }}>{scene === "explore" ? "重播交接" : "試播交接"}</button>
      {playing && <button type="button" onClick={() => setSkip(true)}>跳到地質探勘</button>}
    </div>
  </main>;
}
