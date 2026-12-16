import { useEffect, useRef, type ReactNode } from "react";
import { GROUPS } from "../../../shared/config.ts";
import type { ScreenView } from "../../../shared/types.ts";
import { PixelSprite } from "../components/PixelSprite.tsx";
import { portraits } from "../components/characterArt.ts";
import { groupMascots } from "../components/FieldMascot.tsx";
import { useCountdown } from "../connection.ts";
import { AnswerBoard, QuizResultCards, type QuizRep } from "./QuizAnswer.tsx";
import { playSound } from "./sound.ts";
import "../styleguide/tvQuestion.css";

const lights = 15;

export function TvStage({ number, total, topic, text, picture, reps, left, seconds, ended, revealed, board, results }: {
  number: number; total: number; topic?: string; text: string; picture?: ReactNode; reps: readonly QuizRep[];
  left: number | null; seconds: number; ended: boolean; revealed: boolean; board?: ReactNode; results?: ReactNode;
}) {
  const urgent = !ended && !revealed && left !== null && left > 0 && left <= 5;
  const lit = ended || revealed ? 0 : left === null ? lights : Math.ceil(left / Math.max(1, seconds) * lights);
  return <section className="quiz-tv-stage" aria-label="酒精知識王出題">
      <header className="quiz-tv-header">
        <p>酒精知識王 <small>{topic && <>{topic}　</>}第 {number} / {total} 題</small></p>
        <div className="quiz-tv-clock" role={revealed ? undefined : "timer"} aria-label={revealed ? undefined : ended ? "剩餘 0 秒" : left === null ? "尚未開始倒數" : `剩餘 ${left} 秒`}>
          {revealed ? "揭曉" : ended ? "00" : left === null ? "準備" : String(left).padStart(2, "0")}
        </div>
      </header>
      <div className="quiz-tv-lights" aria-hidden="true">
        {Array.from({length: lights}, (_, i) => <i key={i} data-lit={i < lit} />)}
      </div>
      <div className="quiz-tv-cabinet">
        <div className={`quiz-tv-glass${picture ? " has-picture" : ""}`}>
          <h1>{text}</h1>
          {picture}
          {board}
        </div>
        <div className="quiz-tv-dials" aria-hidden="true"><i /><i /><span /></div>
        {ended && !revealed && <p className="quiz-tv-timeup" role="status"><strong>TIME UP！</strong><span>時間到</span></p>}
      </div>
      {revealed ? results : <footer className="quiz-tv-floor">
        <div className="quiz-tv-reps" aria-label="本題上台代表">
          {reps.map(rep => <div key={rep.group.id} className="quiz-tv-rep">
            <PixelSprite sprite={portraits[rep.mascot].christmas} />
            {urgent && <i className="quiz-tv-sweat" aria-hidden="true" />}
            <span><small style={{color: rep.group.color}}>{rep.group.name}</small><strong>{rep.name}</strong></span>
          </div>)}
        </div>
        <div className="quiz-tv-host">
          <PixelSprite sprite={portraits.小岩石.christmas} label="小岩石" />
          {urgent && <span className="quiz-tv-watch" aria-hidden="true">◷</span>}
          {ended && <span className="quiz-tv-whistle" aria-hidden="true" />}
        </div>
      </footer>}
  </section>;
}

export function QuizTelevision({ view, clockOffset }: { view: ScreenView; clockOffset: number }) {
  const left = useCountdown(view.deadline, clockOffset);
  const quiz = view.quiz;
  const revealed = view.phase === "reveal";
  const ended = view.phase === "locked" || (!revealed && left === 0);
  const urgent = !ended && !revealed && left !== null && left > 0 && left <= 5;
  const initialReveal = useRef(revealed);
  const wasEnded = useRef(ended);
  const last = useRef(left);
  useEffect(() => {
    if (urgent && left !== last.current) playSound("tick");
    if (ended && !wasEnded.current) playSound("quizWhistle");
    last.current = left;
    wasEnded.current = ended;
  }, [ended, left, urgent]);

  const reps: QuizRep[] = (quiz?.groups ?? []).map(id => {
    const draw = [...view.draws].reverse().find(candidate => candidate.group === id);
    return {
      group: GROUPS.find(group => group.id === id)!,
      mascot: groupMascots[id],
      name: draw?.winnerName ?? "（沒有成員）",
      correct: revealed ? draw?.correct : null,
      credit: revealed ? draw?.credit : null,
      score: revealed ? draw?.score : undefined,
    };
  });
  const answer = revealed ? quiz?.answer : null;
  const animate = !initialReveal.current;
  return <main className="quiz-tv-preview quiz-projection" data-urgent={urgent} data-ended={ended} data-revealed={revealed}>
    <TvStage number={view.qIndex + 1} total={view.qTotal}
      topic={quiz?.topic ? `${quiz.topic.name} ${quiz.topic.index}/${quiz.topic.count}` : undefined} text={quiz?.text ?? "等待題目…"}
      picture={quiz?.imageUrl ? <div className="quiz-tv-picture"><img src={quiz.imageUrl} alt="題目附圖" /></div> : undefined}
      reps={reps} left={left} seconds={view.timeLimit} ended={ended} revealed={revealed}
      board={answer ? <AnswerBoard answer={answer} explanation={quiz?.explanation ?? ""} animate={animate} /> : null}
      results={revealed ? <QuizResultCards reps={reps} answer={answer ?? ""} animate={animate} /> : null} />
  </main>;
}
