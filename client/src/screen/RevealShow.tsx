import { useEffect } from "react";
import { GROUPS } from "../../../shared/config.ts";
import type { ScreenView } from "../../../shared/types.ts";
import { FloorMap, type Marker } from "../components/FloorMap.tsx";
import { groupColor, groupName } from "../groups.ts";
import { motionReduced } from "./ScreenOverlays.tsx";
import { playSound } from "./sound.ts";

/**
 * 揭曉的節奏（毫秒）：落點一組一組出現 → 正解落下 → 正解名稱、本題最佳。
 * 要改節奏：改這兩個數字，並同步 screen.css 裡 `.reveal-g*`、`.reveal-late` 的 animation-delay。
 */
const GROUP_STEP_MS = 300;
const ANSWER_AT_MS = GROUP_STEP_MS * GROUPS.length + 300;

/** 揭曉：地圖上所有落點（依組別上色）＋顯眼的正解＋正解名稱與本題最佳 */
export function RevealShow({ view }: { view: ScreenView }) {
  const r = view.reveal;

  // 音效跟著畫面節奏
  useEffect(() => {
    if (!r || motionReduced()) {
      if (r) playSound("reveal");
      return;
    }
    const timers = GROUPS.map((_, i) => setTimeout(() => playSound("dot"), i * GROUP_STEP_MS));
    timers.push(setTimeout(() => playSound("reveal"), ANSWER_AT_MS));
    return () => timers.forEach(clearTimeout);
    // 每一題只播一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.qIndex]);

  if (!r) return null;
  const floor = r.answer.floor;
  const onFloor = view.guesses.filter((g) => g.point.floor === floor);
  const groupIndex = (id: string) => GROUPS.findIndex((g) => g.id === id);
  const markers: Marker[] = [
    ...onFloor.map((g) => ({
      x: g.point.x,
      y: g.point.y,
      color: groupColor(g.group),
      kind: "dot" as const,
      className: `reveal-dot reveal-g${groupIndex(g.group)}`,
    })),
    // 各組被抽中的代表：用大頭針標出（一般模式；黑板模式的落點就是代表的標記）
    ...view.draws.flatMap((d) =>
      d.winnerPoint && d.winnerPoint.floor === floor && view.mode === "phone"
        ? [
            {
              x: d.winnerPoint.x,
              y: d.winnerPoint.y,
              color: groupColor(d.group),
              kind: "pin" as const,
              className: "reveal-rep reveal-late",
            },
          ]
        : [],
    ),
    // 正解：脈動的光圈＋黑色外框的大星星（外框是墊在下面的一顆黑星）
    { x: r.answer.x, y: r.answer.y, color: "transparent", kind: "dot", className: "answer-ring reveal-late" },
    { x: r.answer.x, y: r.answer.y, color: "var(--color-ink)", kind: "star", className: "answer-star-edge reveal-late" },
    { x: r.answer.x, y: r.answer.y, color: "var(--color-signal)", kind: "star", className: "answer-star reveal-late" },
  ];
  const wrongFloor = view.guesses.length - onFloor.length;
  const board = view.mode === "board";

  return (
    <main className="reveal-show">
      <div className="reveal-map">
        <FloorMap floor={floor} markers={markers} />
      </div>
      <aside>
        {/* 一般模式右邊還要放各組代表和本題最佳，放不下照片（出題時已經看過） */}
        {view.imageUrl && board && <img className="thumb" src={view.imageUrl} alt="題目照片" />}
        <div className="reveal-answer reveal-late">
          <p className="reveal-label">正解 · {floor}</p>
          <h1 className="title">{r.answerName}</h1>
          {r.note && <p className="note">{r.note}</p>}
        </div>
        {/* 各組被抽中的代表與全組得分（一般模式在揭曉前已經抽好） */}
        {view.draws.length > 0 && (
          <ul className={`draw-done reveal-late${board ? "" : " reveal-reps"}`} aria-label="各組代表的分數">
            {view.draws.map((d) => (
              <li key={d.seq}>
                <span style={{ color: groupColor(d.group) }}>{groupName(d.group)}</span>
                <span>{d.winnerName ?? "—"}</span>
                <span>{d.winnerPoint ? d.score.toLocaleString() : board ? "放棄" : "0"}</span>
              </li>
            ))}
          </ul>
        )}
        {!board && (
          <>
            {r.best.length > 0 && (
              <div className="reveal-best reveal-late">
                <p className="reveal-label">本題最佳</p>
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
            <p className="reveal-stat">
              共 {view.guesses.length} 人作答，{wrongFloor} 人猜錯樓層
            </p>
          </>
        )}
      </aside>
    </main>
  );
}
