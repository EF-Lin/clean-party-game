import { useRef, useState } from "react";
import { StudyRoom } from "../screen/StudyRoom.tsx";
import { studySurprises, type StudySurprise } from "./StudyAmbience.tsx";
import { motionMode } from "../theme/motion.ts";

const joined = [12, 15, 9, 11, 8];
const playerUrl = new URL("/", window.location.origin).href;

export function StudyPreview() {
  const [playing, setPlaying] = useState(() => motionMode() === "full");
  const [manualSurprise, setManualSurprise] = useState<{ name: StudySurprise; id: number } | null>(null);
  const [visitor, setVisitor] = useState(-1);
  const nextId = useRef(0);
  const counts = joined.map((count, i) => count + Math.floor((visitor + joined.length - i) / joined.length));

  return <main className="study-preview" aria-label="酒精知識王・聖誕研究室預覽">
    <StudyRoom playerUrl={playerUrl} joined={counts} playing={playing} manualSurprise={manualSurprise} preview />
    <div className="study-controls">
      <a href="/styleguide">‹ 樣式預覽</a>
      <button type="button" onClick={() => {
        setPlaying(value => !value);
        setManualSurprise(null);
      }}>{playing ? "暫停環境動畫" : "播放環境動畫"}</button>
      <label>預覽彩蛋 <select value="" onChange={event => setManualSurprise({name: event.target.value as StudySurprise, id: ++nextId.current})}>
        <option value="" disabled>選一個彩蛋</option>
        {studySurprises.map(({name,label}) => <option key={name} value={name}>{label}</option>)}
      </select></label>
      <button type="button" onClick={() => setVisitor(value => value + 1)}>模擬玩家加入</button>
    </div>
  </main>;
}
