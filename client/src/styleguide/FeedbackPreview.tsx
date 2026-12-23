import { useEffect, useRef, useState } from "react";
import { auditionSound, type SoundName } from "../screen/sound.ts";
import "./feedbackPreview.css";

type Cue = { label: string; sound: SoundName };
const sections: { title: string; cues: Cue[] }[] = [
  { title: "酒精知識王", cues: [
    { label: "玩家加入", sound: "join" },
    { label: "拉霸滾輪", sound: "rouletteTick" },
    { label: "拉霸停輪", sound: "slotStop" },
    { label: "雪克杯搖冰塊", sound: "shaker" },
    { label: "倒酒入杯", sound: "pour" },
    { label: "抽代表揭曉（碰杯）", sound: "crystalChime" },
    { label: "復古電視開機", sound: "tvPower" },
    { label: "最後五秒滴答", sound: "tick" },
    { label: "時間到", sound: "quizWhistle" },
    { label: "答案翻字", sound: "flipLetter" },
    { label: "答對", sound: "quizCorrect" },
    { label: "答錯", sound: "quizWrong" },
  ] },
  { title: "地質探勘", cues: [
    { label: "地層轉場", sound: "fieldWipe" },
    { label: "切換樓層", sound: "fieldSwitch" },
    { label: "放置圖釘", sound: "fieldPin" },
    { label: "送出答案", sound: "coin" },
    { label: "五秒內尚未送出", sound: "tick" },
    { label: "敲晶洞", sound: "fieldHammer" },
    { label: "晶洞裂開", sound: "bang" },
    { label: "正解定位", sound: "fieldLocate" },
  ] },
  { title: "排行榜與總結算", cues: [
    { label: "分數累加", sound: "coin" },
    { label: "名次超車", sound: "overtake" },
    { label: "揭曉名次", sound: "drum" },
    { label: "冠軍揭曉", sound: "fanfare" },
  ] },
];

export function FeedbackPreview() {
  const [status, setStatus] = useState("點選一個音效試播。");
  const request = useRef(0);
  useEffect(() => () => {
    request.current++;
  }, []);

  async function sound(cue: Cue) {
    const id = ++request.current;
    const played = await auditionSound(cue.sound);
    if (id === request.current) setStatus(played ? `音效已試播・${cue.label}` : "瀏覽器未開啟音效。");
  }

  return <main className="feedback-preview">
    <nav><a href="/styleguide">‹ 樣式預覽</a>　<a href="/styleguide?preview=music">‹ 主題旋律</a>　<a href="/styleguide?preview=farewell">退休片尾 ›</a></nav>
    <header><h1>遊戲音效</h1></header>
    <div className="feedback-status">
      <p role="status">{status}</p>
    </div>
    <div className="feedback-sections">
      {sections.map(section => <section key={section.title}>
        <h2>{section.title}</h2>
        <ul>{section.cues.map(cue => <li key={cue.label}>
          <span>{cue.label}</span>
          <button type="button" aria-label={`試聽${cue.label}`} onClick={() => void sound(cue)}>試聽</button>
        </li>)}</ul>
      </section>)}
    </div>
  </main>;
}
