import { useEffect, useRef, useState } from "react";
import { PixelIcon } from "../components/PixelIcon.tsx";
import { playSound } from "../screen/sound.ts";
import { DemoResults, demoReps } from "./QuizRevealPreview.tsx";
import { TvStage } from "../screen/QuizTelevision.tsx";
import { AnswerBoard } from "../screen/QuizAnswer.tsx";

const questions = [
  { text: "下圖中透明、呈六角柱狀的礦物是什麼？", picture: true, seconds: 15, answer: "石英", explanation: "石英晶體常呈六角柱狀，透明無色的石英也稱水晶。" },
  { text: "岩漿在地表冷卻凝固後，形成的岩石屬於哪一大類？", picture: false, seconds: 10, answer: "火成岩", explanation: "岩漿冷卻會形成火成岩。在地表快速冷卻形成的類型也叫噴出岩。" },
];

export function TvQuestionPreview() {
  const [questionIndex, setQuestionIndex] = useState(0);
  const [deadline, setDeadline] = useState<number | null>(null);
  const [left, setLeft] = useState<number | null>(null);
  const [reveal, setReveal] = useState(0);
  const [showAll, setShowAll] = useState(false);
  const last = useRef<number | null>(null);
  const question = questions[questionIndex];
  const ended = left === 0;
  const revealed = reveal !== 0;
  const reps = showAll ? demoReps : [demoReps[0], demoReps[2]];
  const urgent = left !== null && left >= 1 && left <= 5;

  useEffect(() => {
    if (deadline === null) return;
    function update() {
      const seconds = Math.max(0, Math.ceil((deadline! - performance.now()) / 1000));
      if (seconds === last.current) return;
      last.current = seconds;
      setLeft(seconds);
      if (seconds === 0) {
        playSound("quizWhistle");
        setDeadline(null);
      } else if (seconds <= 5) playSound("tick");
    }
    const timer = window.setInterval(update, 50);
    update();
    return () => window.clearInterval(timer);
  }, [deadline]);

  function reset() {
    last.current = null;
    setDeadline(null);
    setLeft(null);
    setReveal(0);
  }

  return <main className="quiz-tv-preview" data-urgent={urgent} data-ended={ended && !revealed} data-revealed={revealed}>
    <nav><a href="/styleguide?preview=crystal">‹ 水晶球抽代表</a>　<a href="/styleguide?preview=arcade-standings">復古街機排行榜 ›</a></nav>
    <TvStage number={questionIndex + 1} total={questions.length} text={question.text}
      picture={question.picture ? <div className="quiz-tv-picture" role="img" aria-label="六角柱狀晶體示意圖"><span className="quiz-tv-rock" /><PixelIcon name="quartz" /></div> : undefined}
      reps={reps} left={left} seconds={question.seconds} ended={ended} revealed={revealed}
      board={revealed ? <AnswerBoard key={reveal} answer={question.answer} explanation={question.explanation} /> : null}
      results={revealed ? <DemoResults key={reveal} reps={reps} questionIndex={questionIndex} answer={question.answer} /> : null} />
    <div className="quiz-tv-controls">
      <label>示範題 <select value={questionIndex} disabled={deadline !== null} onChange={event => {
        reset();
        setQuestionIndex(Number(event.target.value));
        playSound("tvPower");
      }}><option value="0">附圖題</option><option value="1">純文字題</option></select></label>
      <label>示範組別 <select value={showAll ? "all" : "two"} disabled={deadline !== null} onChange={event => {
        reset();
        setShowAll(event.target.value === "all");
      }}><option value="two">兩組</option><option value="all">五組</option></select></label>
      {ended && <button type="button" onClick={() => setReveal(value => value + 1)}>{revealed ? "重播揭曉" : "揭曉答案"}</button>}
      {deadline !== null ? <button type="button" onClick={() => {
        last.current = 0;
        setDeadline(null);
        setLeft(0);
        playSound("quizWhistle");
      }}>提前結束</button> : <button type="button" onClick={() => {
        if (ended) reset();
        else {
          setLeft(question.seconds);
          setDeadline(performance.now() + question.seconds * 1000);
        }
      }}>{ended ? "重設倒數" : "開始倒數"}</button>}
    </div>
  </main>;
}
