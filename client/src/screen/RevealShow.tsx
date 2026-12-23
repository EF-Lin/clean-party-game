import { useEffect, useState } from "react";
import type { DrawResult, ScreenView } from "../../../shared/types.ts";
import { FloorMap, type MapLine, type Marker } from "../components/FloorMap.tsx";
import { FieldMascot } from "../components/FieldMascot.tsx";
import { groupColor, groupName } from "../groups.ts";
import { motionReduced } from "./ScreenOverlays.tsx";
import { playSound } from "./sound.ts";
import S from "../content/screen.json";
import { fill } from "../content/text.tsx";

/**
 * 揭曉的節奏（毫秒）：正解落下 → 各組代表一組一組揭曉。
 * 解說圖片、本題最佳不會自動出現，等主持人按「顯示解說圖片」「顯示本題最佳」。
 * 要改節奏：改這三個數字就好（CSS 只負責每一步自己的進場動畫）。
 */
const ANSWER_AT_MS = 500;
const FIRST_GROUP_AT_MS = 1700;
const GROUP_STEP_MS = 1300;

/**
 * 每一次揭曉只播一次動畫：重新整理或斷線重連時直接顯示結果。
 * 重抽代表後會再揭曉一次，抽籤流水號不同，所以會重播。
 */
function playedKey(view: ScreenView) {
  return `reveal-played:${view.stage}-${view.qIndex}-${view.draws.map((d) => d.seq).join(".")}`;
}

/** 揭曉：正解 → 各組代表的落點與全組得分（一組一組）→ 主持人按下後顯示解說圖片（有附圖才有，蓋在地圖上）→ 本題最佳（右欄換成名單，地圖標出落點） */
export function RevealShow({ view }: { view: ScreenView }) {
  const r = view.reveal;
  const n = view.draws.length;
  /** 0 = 還沒開始；1 = 正解出現；1 + k = 已揭曉 k 組；n + 2 = 各組都揭曉 */
  const done = n + 2;
  const [step, setStep] = useState(() => {
    if (!r || motionReduced()) return done;
    try {
      if (sessionStorage.getItem(playedKey(view))) return done;
    } catch {
      // 不能用 sessionStorage 就每次都播
    }
    return 0;
  });

  useEffect(() => {
    if (!r) return;
    if (step >= done) {
      // 直接顯示結果時只響一聲
      playSound("fieldLocate");
      return;
    }
    try {
      sessionStorage.setItem(playedKey(view), "1");
    } catch {
      // 忽略
    }
    const timers = [
      setTimeout(() => {
        setStep(1);
        playSound("fieldLocate");
      }, ANSWER_AT_MS),
      ...view.draws.map((d, i) =>
        setTimeout(
          () => {
            setStep(2 + i);
            playSound(d.score > 0 ? "coin" : "dot");
          },
          FIRST_GROUP_AT_MS + i * GROUP_STEP_MS,
        ),
      ),
      setTimeout(() => setStep(done), FIRST_GROUP_AT_MS + n * GROUP_STEP_MS),
    ];
    return () => timers.forEach(clearTimeout);
    // 每次掛載只排一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!r) return null;
  const floor = r.answer.floor;
  const board = view.mode === "board";
  const answerShown = step >= 1;
  /** 第 i 組（依抽籤順序）揭曉了沒 */
  const shown = (i: number) => step >= 2 + i;
  const current = step >= 2 && step < done ? step - 2 : -1;
  // 主持人公布後伺服器才送名單；各組還沒揭曉完就先等動畫。
  // 本題最佳和代表清單放在右欄同一個位置，輪流出現（一起放會超出畫面）
  const showBest = !board && step >= done && r.best.length > 0;

  // 解說圖片放在地圖的位置；公布本題最佳時要看落點，換回地圖
  const showPicture = r.explanationShown && step >= done && !showBest;

  const markers: Marker[] = [];
  const lines: MapLine[] = [];
  // 全體玩家的落點：淡淡的當背景（黑板模式只有代表）
  if (!board) {
    for (const g of view.guesses) {
      if (g.point.floor !== floor) continue;
      markers.push({ x: g.point.x, y: g.point.y, color: groupColor(g.group), kind: "dot", className: "reveal-bg" });
    }
  }
  if (answerShown) {
    markers.push(
      { x: r.answer.x, y: r.answer.y, color: "transparent", kind: "dot", className: "answer-ring" },
      { x: r.answer.x, y: r.answer.y, color: "var(--color-ink)", kind: "star", className: "answer-star-edge" },
      { x: r.answer.x, y: r.answer.y, color: "var(--color-signal)", kind: "star", className: "answer-star" },
    );
  }
  view.draws.forEach((d, i) => {
    const p = d.winnerPoint;
    if (!shown(i) || !p || p.floor !== floor) return;
    const color = groupColor(d.group);
    lines.push({ x1: p.x, y1: p.y, x2: r.answer.x, y2: r.answer.y, color, className: "rep-line" });
    markers.push(
      { x: p.x, y: p.y, color, kind: "pin", className: `reveal-rep${i === current ? " now" : ""}` },
      { x: p.x, y: p.y, color, kind: "dot", className: "rep-score", label: d.score.toLocaleString() },
    );
  });
  // 本題最佳的落點：組別色圖釘，旁邊寫名字
  if (showBest) {
    for (const b of r.best) {
      if (b.point.floor !== floor) continue;
      const color = groupColor(b.group);
      markers.push(
        { x: b.point.x, y: b.point.y, color, kind: "pin", className: "reveal-best-pin" },
        { x: b.point.x, y: b.point.y, color, kind: "dot", className: "best-label", label: `★ ${b.name}` },
      );
    }
  }

  const wrongFloor = view.guesses.length - view.guesses.filter((g) => g.point.floor === floor).length;

  return (
    <main className="reveal-show">
      <div className="reveal-map">
        <FloorMap floor={floor} markers={markers} lines={lines} />
        {!board && (
          <p className={`reveal-stat${step >= done ? " in" : " hidden"}`}>
            {fill(S.reveal.stat, { n: view.guesses.length, wrong: wrongFloor })}
          </p>
        )}
        {/* 揭曉時就先掛上（隱藏），主持人按下時圖片已經載入好 */}
        {r.explanationImageUrl && (
          <div className={`reveal-picture${showPicture ? " in" : " hidden"}`}>
            <img src={r.explanationImageUrl} alt={S.reveal.picture} />
          </div>
        )}
      </div>
      <aside>
        <div className={`reveal-answer${answerShown ? " in" : " hidden"}`}>
          <p className="reveal-label">{fill(S.reveal.answer, { floor })}</p>
          <h1 className="title">{r.answerName}</h1>
          {r.note && <p className="note">{r.note}</p>}
        </div>
        {n > 0 && !showBest && (
          <ul className="reveal-reps" aria-label={S.reveal.repsLabel}>
            {view.draws.map((d, i) => (
              <RepRow key={d.seq} draw={d} floor={floor} board={board} shown={shown(i)} now={i === current} />
            ))}
          </ul>
        )}
        {showBest && (
              <div className="reveal-best in">
                <p className="reveal-label">{S.reveal.best}</p>
                <ol>
                  {r.best.map((b, i) => (
                    <li key={`${b.name}-${i}`}>
                      <span className="who" style={{ color: groupColor(b.group) }}>
                        {b.name}
                        <small>{groupName(b.group)}</small>
                      </span>
                      <span className="pts">{b.score.toLocaleString()}</span>
                    </li>
                  ))}
                </ol>
              </div>
        )}
      </aside>
    </main>
  );
}

/** 右側一組：組名、代表、全組得分（還沒輪到時顯示「？」） */
function RepRow({
  draw: d,
  floor,
  board,
  shown,
  now,
}: {
  draw: DrawResult;
  floor: string;
  board: boolean;
  shown: boolean;
  now: boolean;
}) {
  let note: string | null = null;
  if (shown) {
    if (!d.winnerName) note = board ? S.reveal.noMember : S.reveal.noAnswer;
    else if (!d.winnerPoint) note = board ? S.reveal.gaveUp : S.reveal.noGuess;
    else if (d.winnerPoint.floor !== floor) note = fill(S.reveal.wrongFloor, { floor: d.winnerPoint.floor });
  }
  return (
    <li
      className={`${shown ? "on" : ""}${now ? " now" : ""}`}
      style={{ "--c": groupColor(d.group) } as React.CSSProperties}
    >
      <span className="grp"><FieldMascot group={d.group} />{groupName(d.group)}</span>
      <span className="rep">{d.winnerName ?? "—"}</span>
      <span className="pts">
        <b>{shown ? d.score.toLocaleString() : "？"}</b>
      </span>
      {note && <span className="why">{note}</span>}
    </li>
  );
}
