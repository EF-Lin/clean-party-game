import { useEffect, useRef, useState, type CSSProperties } from "react";
import { GROUPS } from "../../../shared/config.ts";
import { MathText, hasMath } from "../components/MathText.tsx";
import { PixelSprite } from "../components/PixelSprite.tsx";
import { portraits, type Character } from "../components/characterArt.ts";
import { playSound } from "./sound.ts";
import { motionMode } from "../theme/motion.ts";
import { frameFor } from "../styleguide/characterMotion.ts";
import S from "../content/screen.json";
import { fill } from "../content/text.tsx";
import "../styleguide/quizReveal.css";

const letterStep = 110;
const cardStep = 500;
const letterDelay = (index: number) => Math.min(index * letterStep, 1500);
const boardTime = (answer: string) => letterDelay([...answer].length) + 450;
export function AnswerBoard({answer, explanation, animate = true}: {answer: string; explanation: string; animate?: boolean}) {
  const letters = [...answer];
  // 太長或有數學式的答案不逐字翻牌，整句直接顯示
  const long = letters.length > 20 || hasMath(answer);
  useEffect(() => {
    if (!animate || motionMode() === "reduce") return;
    const timers = (long ? [answer] : [...answer].slice(0, 14)).map((_, i) =>
      window.setTimeout(() => playSound("flipLetter"), i * letterStep));
    return () => timers.forEach(window.clearTimeout);
  }, [animate, answer, long]);
  return <section className="quiz-answer" data-static={!animate} aria-label={fill(S.tv.answerLabel, { answer })}>
    <p className="quiz-answer-label">{S.tv.answer}</p>
    {long ? <p className="quiz-answer-long" aria-hidden="true"><MathText text={answer} /></p> :
      <div className="quiz-answer-letters" aria-hidden="true">
        {letters.map((letter, i) => <span key={i} style={{"--letter-delay": `${letterDelay(i)}ms`} as CSSProperties}>{letter}</span>)}
      </div>}
    {explanation && <p className="quiz-answer-explanation" style={{"--explanation-delay": `${boardTime(answer)-220}ms`} as CSSProperties}><MathText text={explanation} /></p>}
  </section>;
}

export type QuizRep = {
  group: typeof GROUPS[number];
  mascot: Character;
  name: string;
  correct?: boolean | null;
  /** 給分比例：1 = 答對、0 = 答錯、之間 = 部分給分 */
  credit?: number | null;
  score?: number;
};

/** 部分給分：有得分但不是滿分 */
const isPartial = (rep: QuizRep) => rep.credit != null && rep.credit > 0 && rep.credit < 1;

export function QuizResultCards({ reps, answer, animate = true }: {
  reps: readonly QuizRep[]; answer: string; animate?: boolean;
}) {
  const reduce = !animate || motionMode() === "reduce";
  const [visible, setVisible] = useState(reduce ? reps.length : 0);
  useEffect(() => {
    if (reduce) return;
    const timers = Array.from({length: reps.length}, (_, i) => window.setTimeout(() => {
      setVisible(i + 1);
    }, boardTime(answer) + i * cardStep));
    return () => timers.forEach(window.clearTimeout);
  }, [reps.length, answer, reduce]);
  const played = useRef(0);
  useEffect(() => {
    if (!reduce) for (let i = played.current; i < visible; i++) {
      const passed = reps[i]?.correct;
      if (passed != null) playSound(passed ? "quizCorrect" : "quizWrong");
    }
    played.current = visible;
  }, [reduce, reps, visible]);
  return <section className="quiz-results" data-static={reduce} aria-label={S.tv.resultsLabel} aria-live="polite">
    {reps.map((rep, i) => {
      const {group, name, mascot} = rep;
      const revealed = i < visible;
      const passed = rep.correct;
      const partial = isPartial(rep);
      return <article key={group.id} className="quiz-score-card" data-group={group.id}
        data-result={!revealed ? "pending" : passed == null ? "absent" : partial ? "partial" : passed ? "correct" : "wrong"}>
        <div className="quiz-score-mascot">
          <PixelSprite sprite={portraits[mascot].christmas} />
          {revealed && passed && !partial && !reduce && ([1, 2, 3] as const).map(pose => (
            <span className="quiz-celebrate-frame" key={pose} style={{"--pose-delay": `${(pose-1)*125}ms`} as CSSProperties}>
              <PixelSprite sprite={frameFor(mascot, true, pose)} />
            </span>
          ))}
          {revealed && passed != null && <i className="quiz-score-effect" aria-hidden="true" />}
        </div>
        <div className="quiz-score-name"><small style={{color:group.color}}>{group.name}</small><strong>{name}</strong></div>
        <div className="quiz-score-stamp">
          {revealed && passed == null ? <span>???</span> : revealed && partial ? <><span>PARTIAL!</span><small>{fill(S.tv.partial, { pct: Math.round(rep.credit! * 100) })}</small></> : revealed ? <><span>{passed ? "CORRECT!" : "WRONG!"}</span><small>{passed ? S.tv.correct : S.tv.wrong}</small></> : <span>？</span>}
        </div>
        <div className="quiz-score-value">{revealed && passed == null ? "???" : revealed && rep.score != null ? `+${rep.score.toLocaleString("zh-TW")}` : "　"}</div>
      </article>;
    })}
  </section>;
}
