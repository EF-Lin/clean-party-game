import { useState } from "react";
import { GROUPS, type Floor } from "../../../shared/config.ts";
import { FloorMap } from "../components/FloorMap.tsx";
import { HandheldScene } from "../player/HandheldScene.tsx";
import { buzz } from "../player/useWakeLock.ts";
import { feedback } from "../player/feedback.ts";
import { playSound } from "../screen/sound.ts";
import { demoReps } from "./QuizRevealPreview.tsx";
import "./handheld.css";

type Stage = "quiz" | "explore";
type Step = "lobby" | "watch" | "selected" | "correct" | "wrong" | "map";
const quizSteps = [
  ["lobby", "等待開場"], ["watch", "台下觀戰"], ["selected", "被抽中"],
  ["correct", "答對"], ["wrong", "答錯"],
] as const;
const exploreSteps = [
  ["lobby", "探勘營地"], ["map", "地圖作答"], ["selected", "被抽中"],
  ["correct", "定位準確"], ["wrong", "樓層錯誤"],
] as const;
const floors = ["1F", "2F", "3F"] as const;
export function HandheldPreview() {
  const [stage, setStage] = useState<Stage>("quiz");
  const [step, setStep] = useState<Step>("lobby");
  const [groupIndex, setGroupIndex] = useState(2);
  const [sound, setSound] = useState(false);
  const [floor, setFloor] = useState<Floor>("2F");
  const [pin, setPin] = useState<{x: number; y: number} | null>(null);
  const [sent, setSent] = useState(false);
  const quiz = stage === "quiz";
  const rep = demoReps[groupIndex];
  const onMap = !quiz && step === "map";
  const result = step === "correct" || step === "wrong";
  const picked = step === "selected";
  const stages = quiz ? quizSteps : exploreSteps;
  const otherReps = demoReps.filter((_, i) => i !== groupIndex).slice(0,2);

  function choose(next: Step) {
    setStep(next);
    setPin(null);
    setSent(false);
    if (next === "selected") {
      buzz(feedback.picked);
      if (sound) playSound("fanfare");
    } else if (next === "correct" || next === "wrong") {
      buzz(feedback[next]);
      if (sound) playSound(next === "correct" ? "quizCorrect" : "quizWrong");
    }
  }

  return <main className="handheld-preview" data-stage={stage}>
    <nav><a href="/styleguide?preview=arcade-standings">‹ 復古街機排行榜</a></nav>
    <section className="handheld-shell" aria-label="掌上遊戲機手機預覽">
      <header className="handheld-title"><h1>{quiz ? "酒精知識王" : "地質探勘"}</h1><span>● 已連線</span></header>
      <div className="handheld-screen" data-view={step} data-group={rep.group.id}>
        <div className="handheld-id"><small style={{color:rep.group.color}}>{rep.group.name}</small><strong>{rep.name}</strong></div>
        {onMap ? <div className="handheld-map">
          <h2>{sent ? "已送出 ✓" : "在平面圖上選擇地點"}</h2>
          <div className="handheld-floors" aria-label="選擇樓層">
            {floors.map(value => <button key={value} type="button" aria-pressed={floor === value} onClick={() => {
              setFloor(value); setPin(null); buzz(feedback.switchFloor);
              if (sound) playSound("fieldSwitch");
            }} disabled={sent}>{value}</button>)}
          </div>
          <FloorMap key={floor} floor={floor} zoomable markers={pin ? [{...pin, color: rep.group.color, kind:"pin"}] : []}
            onPick={sent ? undefined : (x,y) => { setPin({x,y}); buzz(feedback.pin); if(sound) playSound("fieldPin"); }} />
          <button type="button" disabled={!pin || sent} onClick={() => {
            setSent(true); buzz(feedback.submit); if (sound) playSound("coin");
          }}>送出答案</button>
        </div> : <>
          <HandheldScene key={`${stage}-${step}-${rep.group.id}`} group={rep.group.id} festive={quiz}
            picked={picked} watching={step === "watch"} outcome={result ? step === "correct" : null} sound={sound} />
          <div className="handheld-message" aria-live="polite">
            {step === "lobby" && <h2>{quiz ? "等待主持人開場" : "在營地等待出發"}</h2>}
            {step === "watch" && <><h2>請看前方投影幕</h2><p>本題上台組別</p><ul>
              {otherReps.map(({group,name}) => <li key={group.id}>{group.name}・{name}</li>)}
            </ul></>}
            {picked && <><h2>{quiz ? "就是你！" : "你是本題代表！"}</h2>
              <p>{quiz ? `${rep.name}，請上台作答` : "看前面的投影幕，全組分數一起揭曉"}</p></>}
            {result && <><p>{quiz ? "正確答案" : "正解地點"}</p><h2>{quiz ? "石英" : "二樓地質陳列室"}</h2>
              <strong className="handheld-outcome" data-correct={step === "correct"}>
                {quiz ? step === "correct" ? "自己組答對 +3,000" : "自己組答錯 +0" :
                  step === "correct" ? "第 2 樓・自己得分 4,300" : "樓層錯誤・自己得分 0"}</strong></>}
          </div>
        </>}
      </div>
      <div className="handheld-buttons" aria-hidden="true"><i /><div><b /><b /></div></div>
    </section>
    <div className="handheld-controls">
      <label>遊戲 <select value={stage} onChange={e => { setStage(e.target.value as Stage); choose("lobby"); }}>
        <option value="quiz">酒精知識王</option><option value="explore">地質探勘</option></select></label>
      <label>畫面 <select value={step} onChange={e => choose(e.target.value as Step)}>
        {stages.map(([id,label]) => <option key={id} value={id}>{label}</option>)}</select></label>
      <label>組別 <select value={groupIndex} onChange={e => { setGroupIndex(Number(e.target.value)); choose("lobby"); buzz(22); }}>
        {GROUPS.map((group,i) => <option key={group.id} value={i}>{group.name}</option>)}</select></label>
      <button type="button" aria-pressed={sound} onClick={() => {
        setSound(!sound);
        if (!sound) playSound("dot");
      }}>{sound ? "音效已開" : "音效已關"}</button>
    </div>
  </main>;
}
