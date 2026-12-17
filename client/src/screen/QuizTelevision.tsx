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
import { MathText } from "../components/MathText.tsx";
import S from "../content/screen.json";
import { fill } from "../content/text.tsx";

const lights = 15;

export function TvStage({ number, total, topic, text, picture, reps, left, seconds, ended, revealed, board, results }: {
  number: number; total: number; topic?: string; text: string; picture?: ReactNode; reps: readonly QuizRep[];
  left: number | null; seconds: number; ended: boolean; revealed: boolean; board?: ReactNode; results?: ReactNode;
}) {
  const urgent = !ended && !revealed && left !== null && left > 0 && left <= 5;
  const lit = ended || revealed ? 0 : left === null ? lights : Math.ceil(left / Math.max(1, seconds) * lights);
  return <section className="quiz-tv-stage" aria-label={S.tv.label}>
      <header className="quiz-tv-header">
        <p>{S.stage.quiz} <small>{topic && <>{topic}　</>}{fill(S.tv.number, { n: number, total })}</small></p>
        <div className="quiz-tv-clock" role={revealed ? undefined : "timer"} aria-label={revealed ? undefined : ended ? fill(S.tv.left, { left: 0 }) : left === null ? S.tv.notStarted : fill(S.tv.left, { left })}>
          {revealed ? S.tv.revealed : ended ? "00" : left === null ? S.tv.ready : String(left).padStart(2, "0")}
        </div>
      </header>
      <div className="quiz-tv-lights" aria-hidden="true">
        {Array.from({length: lights}, (_, i) => <i key={i} data-lit={i < lit} />)}
      </div>
      <div className="quiz-tv-cabinet">
        <div className={`quiz-tv-glass${picture ? " has-picture" : ""}`}>
          <h1><MathText text={text} /></h1>
          {picture}
          {board}
        </div>
        <div className="quiz-tv-dials" aria-hidden="true"><i /><i /><span /></div>
        {ended && !revealed && <p className="quiz-tv-timeup" role="status"><strong>{S.tv.timeUp}</strong><span>{S.tv.timeUpSub}</span></p>}
      </div>
      {revealed ? results : <footer className="quiz-tv-floor">
        <div className="quiz-tv-reps" aria-label={S.tv.repsLabel}>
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
      name: draw?.winnerName ?? S.draw.noMember,
      correct: revealed ? draw?.correct : null,
      credit: revealed ? draw?.credit : null,
      score: revealed ? draw?.score : undefined,
    };
  });
  const answer = revealed ? quiz?.answer : null;
  const animate = !initialReveal.current;
  // 揭曉後有解說圖片就換成解說圖片（伺服器只在揭曉後送出）
  const explanationPicture = revealed ? (quiz?.explanationImageUrl ?? null) : null;
  const pictureUrl = explanationPicture ?? quiz?.imageUrl ?? null;
  return <main className="quiz-tv-preview quiz-projection" data-urgent={urgent} data-ended={ended} data-revealed={revealed}>
    <TvStage number={view.qIndex + 1} total={view.qTotal}
      topic={quiz?.topic ? `${quiz.topic.name} ${quiz.topic.index}/${quiz.topic.count}` : undefined} text={quiz?.text ?? S.tv.waiting}
      picture={pictureUrl ? <div className="quiz-tv-picture"><img key={pictureUrl} src={pictureUrl} alt={explanationPicture ? S.tv.explanationPictureAlt : S.tv.pictureAlt} /></div> : undefined}
      reps={reps} left={left} seconds={view.timeLimit} ended={ended} revealed={revealed}
      board={answer ? <AnswerBoard answer={answer} explanation={quiz?.explanation ?? ""} animate={animate} /> : null}
      results={revealed ? <QuizResultCards reps={reps} answer={answer ?? ""} animate={animate} /> : null} />
  </main>;
}
