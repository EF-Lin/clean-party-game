import { useEffect, useRef, useState } from "react";
import type { GroupProgress, ScreenView } from "../../../shared/types.ts";
import { useCountdown } from "../connection.ts";
import { groupColor, groupName } from "../groups.ts";
import { motionReduced } from "./ScreenOverlays.tsx";
import { playSound } from "./sound.ts";

/** 倒數剩幾秒開始變紅、滴答 */
const URGENT_SECONDS = 5;

/**
 * 出題中／時間到：照片＋倒數＋時間條＋各組作答進度（黑板模式改顯示上台代表）。
 * 地質知識王：照片換成題目文字（可附圖），右邊是上台代表；揭曉時顯示答案與對錯。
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
    if (view.phase === "locked" && !wasLocked.current) playSound("timeUp");
    wasLocked.current = locked;
  }, [locked]);

  const answered = view.groups.reduce((n, g) => n + g.answered, 0);
  const total = view.groups.reduce((n, g) => n + g.total, 0);

  return (
    <main className="question-show">
      <header>
        <span>
          {quiz && "地質知識王 "}第 {view.qIndex + 1} / {view.qTotal} 題
          {view.mode === "board" && <span className="tag">黑板模式</span>}
        </span>
        <span className={`countdown${urgent ? " urgent" : ""}`}>
          {revealed ? "答案" : locked ? "時間到" : view.deadline === null ? "準備" : `${left ?? "-"}`}
        </span>
      </header>
      <TimeBar view={view} clockOffset={clockOffset} locked={locked} urgent={urgent} />
      <div className="question-body">
        {quiz ? (
          <div className="question-stage quiz-stage">
            <p className="quiz-text">{quiz.text}</p>
            {quiz.imageUrl && <img className="quiz-image" src={quiz.imageUrl} alt="題目圖片" />}
            {revealed && quiz.answer && (
              <div className="quiz-answer">
                <p className="quiz-answer-label">答案</p>
                <p className="quiz-answer-text">{quiz.answer}</p>
                {quiz.explanation && <p className="quiz-explanation">{quiz.explanation}</p>}
              </div>
            )}
            {view.phase === "locked" && <div className="stamp">時間到！</div>}
          </div>
        ) : (
          <div className="question-stage">
            {view.imageUrl && <img className="question-image" src={view.imageUrl} alt="題目照片" />}
            {locked && <div className="stamp">時間到！</div>}
          </div>
        )}
        {quiz ? (
          <aside className="progress">
            <p className="progress-title">上台代表</p>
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
                      {revealed && d?.correct === true && <b className="quiz-mark ok">答對</b>}
                      {revealed && d?.correct === false && <b className="quiz-mark ng">答錯</b>}
                    </span>
                  </li>
                );
              })}
            </ul>
          </aside>
        ) : view.mode === "board" ? (
          <aside className="progress">
            <p className="progress-title">上台代表</p>
            <ul className="answered-bars reps">
              {view.draws.map((d) => (
                <li key={d.seq}>
                  <span className="name" style={{ color: groupColor(d.group) }}>
                    {groupName(d.group)}
                  </span>
                  <span className="rep">{d.winnerName ?? "—"}</span>
                </li>
              ))}
            </ul>
          </aside>
        ) : (
          <aside className="progress">
            <p className="progress-title">
              已作答 <b>{answered}</b>/{total}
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
            {groupName(g.group)}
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
