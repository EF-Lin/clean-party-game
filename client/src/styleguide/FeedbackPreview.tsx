import { useEffect, useRef, useState } from "react";
import { feedback } from "../player/feedback.ts";
import { buzz } from "../player/useWakeLock.ts";
import { auditionSound, type SoundName } from "../screen/sound.ts";
import "./feedbackPreview.css";

type Cue = { label: string; sound: SoundName; pulse?: keyof typeof feedback };
const sections: { title: string; cues: Cue[] }[] = [
  { title: "酒精知識王", cues: [
    { label: "玩家加入", sound: "join" },
    { label: "拉霸滾輪", sound: "rouletteTick" },
    { label: "拉霸停輪", sound: "slotStop", pulse: "groupPicked" },
    { label: "水晶球揭曉", sound: "crystalChime", pulse: "picked" },
    { label: "復古電視開機", sound: "tvPower" },
    { label: "最後五秒滴答", sound: "tick" },
    { label: "時間到", sound: "quizWhistle", pulse: "timeUp" },
    { label: "答案翻字", sound: "flipLetter" },
    { label: "答對", sound: "quizCorrect", pulse: "correct" },
    { label: "答錯", sound: "quizWrong", pulse: "wrong" },
  ] },
  { title: "地質探勘", cues: [
    { label: "地層轉場", sound: "fieldWipe" },
    { label: "切換樓層", sound: "fieldSwitch", pulse: "switchFloor" },
    { label: "放置圖釘", sound: "fieldPin", pulse: "pin" },
    { label: "送出答案", sound: "coin", pulse: "submit" },
    { label: "五秒內尚未送出", sound: "tick", pulse: "warning" },
    { label: "敲晶洞", sound: "fieldHammer" },
    { label: "晶洞裂開", sound: "bang", pulse: "picked" },
    { label: "正解定位", sound: "fieldLocate" },
  ] },
  { title: "排行榜與總結算", cues: [
    { label: "分數累加", sound: "coin" },
    { label: "名次超車", sound: "overtake", pulse: "overtake" },
    { label: "揭曉名次", sound: "drum" },
    { label: "冠軍揭曉", sound: "fanfare", pulse: "champion" },
  ] },
];

export function FeedbackPreview() {
  const [status, setStatus] = useState("點選一個音效或震動試播。");
  const [pattern, setPattern] = useState<number[]>([]);
  const request = useRef(0);
  useEffect(() => () => {
    request.current++;
    buzz(0);
  }, []);

  async function sound(cue: Cue) {
    const id = ++request.current;
    setPattern([]);
    const played = await auditionSound(cue.sound);
    if (id === request.current) setStatus(played ? `音效已試播・${cue.label}` : "瀏覽器未開啟音效。");
  }

  function vibrate(cue: Cue) {
    if (!cue.pulse) return;
    request.current++;
    const rhythm = feedback[cue.pulse];
    setPattern(rhythm);
    let supported = false;
    try { supported = navigator.vibrate?.(rhythm) ?? false; } catch {}
    setStatus(supported ? `震動已送出・${cue.label}` : `此瀏覽器無法震動，已顯示「${cue.label}」的節奏。`);
  }

  return <main className="feedback-preview">
    <nav><a href="/styleguide?preview=music">‹ 主題旋律</a>　<a href="/styleguide?preview=farewell">退休片尾 ›</a></nav>
    <header><h1>遊戲音效與震動</h1></header>
    <div className="feedback-status">
      <p role="status">{status}</p>
      {pattern.length > 0 && <div className="feedback-pattern" aria-label={`震動與停頓，單位毫秒：${pattern.join("、")}`}>
        {pattern.map((ms, i) => <span key={i} data-pulse={i % 2 === 0} style={{flexGrow:ms}}>{ms}</span>)}
        <small>毫秒</small>
      </div>}
    </div>
    <div className="feedback-sections">
      {sections.map(section => <section key={section.title}>
        <h2>{section.title}</h2>
        <ul>{section.cues.map(cue => <li key={cue.label}>
          <span>{cue.label}</span>
          <button type="button" aria-label={`試聽${cue.label}`} onClick={() => void sound(cue)}>試聽</button>
          {cue.pulse && <button type="button" aria-label={`試震動：${cue.label}`} onClick={() => vibrate(cue)}>震動</button>}
        </li>)}</ul>
      </section>)}
    </div>
  </main>;
}
