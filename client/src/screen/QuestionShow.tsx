import { useEffect, useRef, useState } from "react";
import { FieldMascot } from "../components/FieldMascot.tsx";
import type { GroupProgress, QuizView, ScreenView } from "../../../shared/types.ts";
import { useCountdown } from "../connection.ts";
import { groupColor, groupName } from "../groups.ts";
import { motionReduced } from "./ScreenOverlays.tsx";
import { playSound } from "./sound.ts";
import { MathText } from "../components/MathText.tsx";
import S from "../content/screen.json";
import { fill, Rich } from "../content/text.tsx";

/** 倒數剩幾秒開始變紅、滴答 */
const URGENT_SECONDS = 5;

/**
 * 出題中／時間到：照片＋倒數＋時間條＋各組作答進度（黑板模式改顯示上台代表）。
 * 酒精知識王：照片換成題目文字（可附圖），右邊是上台代表；揭曉時顯示答案與對錯。
 */
export function QuestionShow({ view, clockOffset }: { view: ScreenView; clockOffset: number }) {
  const left = useCountdown(view.deadline, clockOffset);
  const quiz = view.mode === "quiz" ? view.quiz : null;
  const revealed = view.phase === "reveal";
  const locked = view.phase === "locked" || revealed;
  const urgent = !locked && left !== null && left <= URGENT_SECONDS;

  // 最後 5 秒每秒滴答一下
  const lastTick = useRef<number | null>(null);
  useEffect(() => {
    if (urgent && left !== null && left > 0 && left !== lastTick.current) playSound("tick");
    lastTick.current = left;
  }, [urgent, left]);

  // 時間到的那一刻（不是一打開畫面就已經鎖定）
  const wasLocked = useRef(locked);
  useEffect(() => {
    if (view.phase === "locked" && !wasLocked.current) playSound(quiz ? "quizWhistle" : "timeUp");
    wasLocked.current = locked;
  }, [locked]);

  const answered = view.groups.reduce((n, g) => n + g.answered, 0);
  const total = view.groups.reduce((n, g) => n + g.total, 0);

  return (
    <main className="question-show">
      <header>
        <span>
          {quiz && S.question.quizPrefix}{fill(S.question.number, { n: view.qIndex + 1, total: view.qTotal })}
          {view.mode === "board" && <span className="tag">{S.draw.board}</span>}
        </span>
        <span className={`countdown${urgent ? " urgent" : ""}`}>
          {revealed ? S.question.answer : locked ? S.question.timeUp : view.deadline === null ? S.question.ready : `${left ?? "-"}`}
        </span>
      </header>
      <TimeBar view={view} clockOffset={clockOffset} locked={locked} urgent={urgent} />
      <div className={`question-body${quiz && revealed ? " quiz-revealed" : ""}`}>
        {quiz ? (
          <QuizStage view={view} quiz={quiz} />
        ) : (
          <div className="question-stage">
            {view.imageUrl && <img className="question-image" src={view.imageUrl} alt={S.question.photoAlt} />}
            {locked && <div className="stamp">{S.question.stamp}</div>}
          </div>
        )}
        {quiz ? (
          <aside className="progress">
            <p className="progress-title">{S.question.reps}</p>
            <ul className="answered-bars reps">
              {quiz.groups.map((g) => {
                const d = view.draws.find((x) => x.group === g);
                return (
                  <li key={g}>
                    <span className="name" style={{ color: groupColor(g) }}>
                      {groupName(g)}
                    </span>
                    <span className="rep">
                      {d?.winnerName ?? "—"}
                      {revealed && d?.correct === true && <b className="quiz-mark ok">{d.credit != null && d.credit < 1 ? fill(S.question.partial, { pct: Math.round(d.credit * 100) }) : S.question.correct}</b>}
                      {revealed && d?.correct === false && <b className="quiz-mark ng">{S.question.wrong}</b>}
                    </span>
                  </li>
                );
              })}
            </ul>
          </aside>
        ) : view.mode === "board" ? (
          <aside className="progress">
            <p className="progress-title">{S.question.reps}</p>
            <ul className="answered-bars reps">
              {view.draws.map((d) => (
                <li key={d.seq}>
                  <span className="name" style={{ color: groupColor(d.group) }}>
                    <FieldMascot group={d.group} />{groupName(d.group)}
                  </span>
                  <span className="rep">{d.winnerName ?? "—"}</span>
                </li>
              ))}
            </ul>
          </aside>
        ) : (
          <aside className="progress">
            <p className="progress-title">
              <Rich text={fill(S.question.answered, { n: answered, total })} />
            </p>
            <AnsweredBars groups={view.groups} />
          </aside>
        )}
      </div>
    </main>
  );
}

/**
 * 時間條：從滿格一格一格縮到 0。
 * 用 CSS 動畫跑（只動 transform），一打開畫面就依伺服器時間算出已經過了多久，
 * 所以中途重新整理或重連，時間條也對得上。
 */
function TimeBar({
  view,
  clockOffset,
  locked,
  urgent,
}: {
  view: ScreenView;
  clockOffset: number;
  locked: boolean;
  urgent: boolean;
}) {
  if (!view.deadline || locked) {
    return (
      <div className="time-bar">
        <span style={{ transform: "scaleX(0)" }} />
      </div>
    );
  }
  return (
    <div className={`time-bar${urgent ? " urgent" : ""}`}>
      <TimeBarFill key={view.deadline} deadline={view.deadline} timeLimit={view.timeLimit} clockOffset={clockOffset} />
    </div>
  );
}

/** 只在掛載時算一次「已經過了多久」：之後交給 CSS 動畫自己跑，重算會讓進度重複累加 */
function TimeBarFill({ deadline, timeLimit, clockOffset }: { deadline: number; timeLimit: number; clockOffset: number }) {
  const [style] = useState(() => {
    const totalMs = timeLimit * 1000;
    const leftMs = Math.max(0, deadline - (Date.now() + clockOffset));
    const elapsed = Math.min(totalMs, Math.max(0, totalMs - leftMs));
    // 每 0.25 秒縮一格（減少動態效果時每秒一格）
    const steps = Math.max(1, Math.round(timeLimit * (motionReduced() ? 1 : 4)));
    return {
      animationDuration: `${totalMs}ms`,
      animationDelay: `${-elapsed}ms`,
      animationTimingFunction: `steps(${steps}, end)`,
    };
  });
  return <span style={style} />;
}

/** 各組作答進度：組名＋小長條＋人數；有人作答時長條彈一下 */
function AnsweredBars({ groups }: { groups: GroupProgress[] }) {
  return (
    <ul className="answered-bars">
      {groups.map((g) => (
        <li key={g.group}>
          <span className="name" style={{ color: groupColor(g.group) }}>
            <FieldMascot group={g.group} />{groupName(g.group)}
          </span>
          <span className="meter">
            <span
              key={g.answered}
              style={{ "--fill": g.total ? g.answered / g.total : 0, background: groupColor(g.group) } as React.CSSProperties}
            />
          </span>
          <span className="count">
            {g.answered}/{g.total}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** 知識王卡片依序翻開的間隔（毫秒） */
const QUIZ_CARD_STEP_MS = 600;

/**
 * 酒精知識王：題目大字置中（有圖時左圖右文）；時間到的印章縮在角落；
 * 顯示答案時，答案大字＋每組一張卡片（答對 +3,000／答錯 +0）依序翻開。
 */
function QuizStage({ view, quiz }: { view: ScreenView; quiz: QuizView }) {
  const revealed = view.phase === "reveal";
  return (
    <div className={`question-stage quiz-stage${quiz.imageUrl ? " has-image" : ""}${revealed ? " revealed" : ""}`}>
      {quiz.imageUrl && <img className="quiz-image" src={quiz.imageUrl} alt={S.question.imageAlt} />}
      <div className="quiz-main">
        <p className="quiz-text"><MathText text={quiz.text ?? ""} /></p>
        {revealed && quiz.answer && (
          <div className="quiz-answer">
            <p className="quiz-answer-label">{S.question.answer}</p>
            <p className="quiz-answer-text"><MathText text={quiz.answer} /></p>
            {quiz.explanation && <p className="quiz-explanation"><MathText text={quiz.explanation} /></p>}
          </div>
        )}
        {revealed && <QuizResults key={`${view.qIndex}`} view={view} groups={quiz.groups} />}
      </div>
      {view.phase === "locked" && <div className="stamp corner">{S.question.stamp}</div>}
    </div>
  );
}

/** 每組一張卡片：組名、代表、對錯、得分。只在「看著它揭曉」時依序翻開與出聲，重新整理直接顯示 */
function QuizResults({ view, groups }: { view: ScreenView; groups: QuizView["groups"] }) {
  const draws = groups.map((g) => [...view.draws].reverse().find((d) => d.group === g));
  const key = `quiz-reveal:${view.qIndex}-${draws.map((d) => d?.seq).join(".")}`;
  const [animate] = useState(() => {
    if (motionReduced()) return false;
    try {
      return !sessionStorage.getItem(key);
    } catch {
      // 不能用 sessionStorage 就每次都播
    }
    return true;
  });

  useEffect(() => {
    if (!animate) return;
    try { sessionStorage.setItem(key, "1"); } catch { /* 瀏覽器停用暫存時仍可播放。 */ }
    const timers = [setTimeout(() => playSound("flipLetter"), 0), ...draws.map((d, i) => setTimeout(() => {
      if (d?.correct != null) playSound(d.correct ? "quizCorrect" : "quizWrong");
    }, 300 + (i + 1) * QUIZ_CARD_STEP_MS))];
    return () => timers.forEach(clearTimeout);
    // 只在揭曉的那一刻排一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <ul className={`quiz-results${animate ? " animate" : ""}`} aria-label={S.question.resultsLabel}>
      {groups.map((g, i) => {
        const d = draws[i];
        const state = d?.correct === true ? "ok" : d?.correct === false ? "ng" : "wait";
        return (
          <li
            key={g}
            className={state}
            style={{ "--c": groupColor(g), "--i": i + 1 } as React.CSSProperties}
          >
            <span className="grp">{groupName(g)}</span>
            <span className="who">{d?.winnerName ?? "—"}</span>
            <span className="mark">{state === "ok" ? S.question.markCorrect : state === "ng" ? S.question.markWrong : S.question.judging}</span>
            {state !== "wait" && <b className="pts">+{(d?.score ?? 0).toLocaleString()}</b>}
          </li>
        );
      })}
    </ul>
  );
}
