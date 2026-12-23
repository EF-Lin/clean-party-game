import { useState } from "react";
import { GROUPS } from "../../../shared/config.ts";
import type { AdminView, Interlude, Stage, TimelineItem } from "../../../shared/types.ts";
import { MathText } from "../components/MathText.tsx";
import type { Act } from "./AdminApp.tsx";
import { useConfirm } from "./ConfirmDialog.tsx";

/** 插播按鈕 */
const INTERLUDE_LABEL: Record<Interlude, string> = {
  lobby: "大廳",
  break: "中場營地",
  roll: "製作名單",
  farewell: "退休動畫",
  star: "Star",
};

const STATUS_LABEL: Record<TimelineItem["status"], string> = {
  current: "進行中",
  played: "出過",
  voided: "作廢",
  upcoming: "",
  skipped: "跳過",
  omitted: "隱藏",
};

const STAGE_LABEL: Record<Stage, string> = { quiz: "酒精知識王", explore: "地質探勘" };

/** 還沒出過（可以排順序）的狀態 */
const movable = (it: TimelineItem) => it.status === "upcoming" || it.status === "skipped" || it.status === "omitted";

/**
 * 時間軸：兩個階段的每一題排成一排，中場是可以拖的一張卡。
 * - 筆電：橫向捲動，拖拉卡片調整還沒出的題目順序（只能在同一階段裡），中場卡拖到哪一題前面就排在那裡。
 * - 手機：直的清單，用 ▲▼ 排順序。
 * 點一張卡會在下方出現它能做的事（跳到這裡、重玩、隱藏、移除、中場排在這題前）。
 */
export function Timeline({ view, act }: { view: AdminView; act: Act }) {
  const confirm = useConfirm();
  const { items, breakAt, breakDone, canUndo } = view.timeline;
  const [selected, setSelected] = useState<number | null>(null);
  const [drag, setDrag] = useState<{ kind: "item"; pos: number } | { kind: "break" } | null>(null);
  const [over, setOver] = useState<number | null>(null);
  if (view.phase === "lobby") return null;

  const sel = items.find((x) => x.pos === selected) ?? null;
  const total = items.length;
  const breakMovable = view.phase !== "break";

  /** 把 from 這題移到 to 這題的位置（同一階段、都還沒出過） */
  const move = (from: number, to: number) => {
    const a = items.find((x) => x.pos === from);
    const b = items.find((x) => x.pos === to);
    if (!a || !b || a === b || a.stage !== b.stage || !movable(a) || !movable(b)) return;
    const list = items.filter((x) => x.stage === a.stage && movable(x));
    const ids = list.map((x) => x.pos);
    ids.splice(ids.indexOf(from), 1);
    ids.splice(ids.indexOf(to) + (from < to ? 1 : 0), 0, from);
    void act("reorderUpcoming", { stage: a.stage, ids: ids.map((p) => idOf(view, p)) });
  };

  const step = (it: TimelineItem, dir: -1 | 1) => {
    const list = items.filter((x) => x.stage === it.stage && movable(x));
    const i = list.findIndex((x) => x.pos === it.pos);
    const other = list[i + dir];
    if (other) move(it.pos, other.pos);
  };

  const jump = async (it: TimelineItem) => {
    const replay = it.status === "played" || it.status === "voided";
    const leaving = view.timeline.items.find((x) => x.status === "current");
    const unfinished = leaving && leaving.pos !== it.pos && !["reveal", "leaderboard"].includes(view.phase);
    const ok = await confirm({
      title: replay ? `重玩${STAGE_LABEL[it.stage]}第 ${it.number} 題？` : `跳到${STAGE_LABEL[it.stage]}第 ${it.number} 題？`,
      body: (
        <>
          {replay && <p>這題原本的作答、抽籤和分數會清掉，重新出一次。</p>}
          {unfinished && <p>目前這題還沒揭曉，離開後會作廢（不計分）；之後可以在「已出過的題目」恢復，或從時間軸重玩。</p>}
          <p>出完這題後，會接著出原本順序上還沒出過的題目。</p>
        </>
      ),
      ok: replay ? "重玩" : "跳過去",
      danger: replay,
    });
    if (ok && (await act("jumpTo", { key: it.pos, expect: view.step }))) setSelected(null);
  };

  const dropOn = (pos: number) => {
    if (drag?.kind === "item") move(drag.pos, pos);
    else if (drag?.kind === "break") void act("setBreakAt", { key: pos });
    setDrag(null);
    setOver(null);
  };

  const breakCard = (pos: number) => (
    <li
      key="break"
      className={`timeline-break${breakDone ? " done" : ""}${view.phase === "break" && !view.stageLobby ? " current" : ""}`}
      draggable={breakMovable}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        setDrag({ kind: "break" });
      }}
      onDragEnd={() => setDrag(null)}
      aria-label={`中場休息，排在第 ${pos + 1} 個位置之前`}
    >
      <span className="timeline-break-title">中場</span>
      <span className="timeline-break-note">{view.phase === "break" && !view.stageLobby ? "進行中" : breakDone ? "播過" : "拖到要休息的地方"}</span>
      <span className="timeline-step-buttons">
        <button
          className="small secondary"
          aria-label="中場往前移一題"
          disabled={!breakMovable || pos <= view.timeline.items.findIndex((x) => x.status === "current") + 1}
          onClick={() => void act("setBreakAt", { key: pos - 1 })}
        >
          ▲
        </button>
        <button
          className="small secondary"
          aria-label="中場往後移一題"
          disabled={!breakMovable || pos >= total}
          onClick={() => void act("setBreakAt", { key: pos + 1 })}
        >
          ▼
        </button>
      </span>
    </li>
  );

  const cards: React.ReactNode[] = [];
  let lastStage: Stage | null = null;
  for (const it of items) {
    if (it.pos === breakAt) cards.push(breakCard(it.pos));
    if (it.stage !== lastStage) {
      cards.push(
        <li key={`stage-${it.stage}`} className="timeline-stage" aria-hidden="true">
          {STAGE_LABEL[it.stage]}
        </li>,
      );
      lastStage = it.stage;
    }
    const canDrag = movable(it);
    cards.push(
      <li
        key={it.pos}
        className="timeline-card"
        data-status={it.status}
        data-selected={selected === it.pos || undefined}
        data-over={over === it.pos || undefined}
        draggable={canDrag}
        onDragStart={(e) => {
          e.dataTransfer.effectAllowed = "move";
          setDrag({ kind: "item", pos: it.pos });
        }}
        onDragEnd={() => {
          setDrag(null);
          setOver(null);
        }}
        onDragOver={(e) => {
          const ok =
            (drag?.kind === "item" && canDrag && items.find((x) => x.pos === drag.pos)?.stage === it.stage) ||
            (drag?.kind === "break" && it.status !== "current" && it.status !== "played" && it.status !== "voided");
          if (!ok) return;
          e.preventDefault();
          setOver(it.pos);
        }}
        onDragLeave={() => setOver((o) => (o === it.pos ? null : o))}
        onDrop={(e) => {
          e.preventDefault();
          dropOn(it.pos);
        }}
      >
        <button
          className="timeline-card-button"
          aria-pressed={selected === it.pos}
          onClick={() => setSelected((s) => (s === it.pos ? null : it.pos))}
        >
          <span className="timeline-number">
            {it.number}
            {STATUS_LABEL[it.status] && <small>{STATUS_LABEL[it.status]}</small>}
          </span>
          <span className="timeline-title">
            {it.topic && <span className="timeline-topic">{it.topic}</span>}
            <MathText text={it.title} />
            {(it.practice || it.exclude) && (
              <span className="timeline-flags">
                {it.practice && "測試題"}
                {it.practice && it.exclude && "・"}
                {it.exclude && `不抽 ${GROUPS.filter((g) => it.exclude!.includes(g.id)).map((g) => g.name).join("、")}`}
              </span>
            )}
          </span>
        </button>
        {canDrag && (
          <span className="timeline-step-buttons">
            <button className="small secondary" aria-label={`${STAGE_LABEL[it.stage]}第 ${it.number} 題往前`} onClick={() => step(it, -1)}>
              ▲
            </button>
            <button className="small secondary" aria-label={`${STAGE_LABEL[it.stage]}第 ${it.number} 題往後`} onClick={() => step(it, 1)}>
              ▼
            </button>
          </span>
        )}
      </li>,
    );
  }
  if (breakAt === total) cards.push(breakCard(total));
  // 放在最後的空位：中場可以拖到最後一題之後
  cards.push(
    <li
      key="end"
      className="timeline-end"
      data-over={over === total || undefined}
      onDragOver={(e) => {
        if (drag?.kind !== "break") return;
        e.preventDefault();
        setOver(total);
      }}
      onDrop={(e) => {
        e.preventDefault();
        dropOn(total);
      }}
    >
      總結算
    </li>,
  );

  return (
    <section className="panel timeline" aria-label="時間軸">
      <div className="timeline-head">
        <h2>時間軸</h2>
        <div className="timeline-tools">
          {view.interlude ? (
            <>
              <span className="tag">插播中：{INTERLUDE_LABEL[view.interlude]}</span>
              <button onClick={() => void act("endInterlude")}>返回遊戲</button>
            </>
          ) : null}
          <span className="timeline-interludes" role="group" aria-label="插播">
            插播
            {(Object.keys(INTERLUDE_LABEL) as Interlude[]).map((k) => (
              <button
                key={k}
                className="small secondary"
                aria-pressed={view.interlude === k}
                onClick={() => void act("startInterlude", { kind: k })}
              >
                {INTERLUDE_LABEL[k]}
              </button>
            ))}
          </span>
          <button
            className="small secondary"
            disabled={!canUndo}
            onClick={async () => {
              const ok = await confirm({
                title: "退回上一步？",
                body: <p>回到上一次按「下一步」、跳轉或重抽之前。那之後收到的作答會一起退掉；倒數從當時剩下的秒數重新開始。</p>,
                ok: "退回",
              });
              if (ok) void act("undo", { expect: view.step });
            }}
          >
            退回上一步
          </button>
        </div>
      </div>

      <ol className="timeline-strip">{cards}</ol>

      {sel && (
        <div className="timeline-actions" role="group" aria-label={`第 ${sel.number} 題`}>
          <span>
            {STAGE_LABEL[sel.stage]}第 {sel.number} 題
          </span>
          {sel.status !== "current" && (
            <button onClick={() => void jump(sel)}>
              {sel.status === "played" || sel.status === "voided" ? "重玩這題" : "跳到這題"}
            </button>
          )}
          {movable(sel) && (
            <button
              className="secondary"
              onClick={() => void act("setOmitted", { key: sel.pos, on: sel.status !== "omitted" })}
            >
              {sel.status === "omitted" ? "恢復出這題" : "隱藏（跳過）"}
            </button>
          )}
          {movable(sel) && (
            <button
              className="danger"
              onClick={async () => {
                const ok = await confirm({
                  title: `移除${STAGE_LABEL[sel.stage]}第 ${sel.number} 題？`,
                  body: (
                    <>
                      <p>這題會從本場的題目移除，後面的題號往前補；出題設定也會改成不出這題。</p>
                      <p className="hint">題目還留在題庫裡。只是先跳過、之後可能再出的話，用「隱藏」就好。退回上一步的紀錄會清掉。</p>
                    </>
                  ),
                  ok: "移除",
                  danger: true,
                });
                if (ok) {
                  setSelected(null);
                  void act("removeFromGame", { key: sel.pos });
                }
              }}
            >
              移除
            </button>
          )}
          {movable(sel) && breakMovable && (
            <button className="secondary" onClick={() => void act("setBreakAt", { key: sel.pos })}>
              中場排在這題前
            </button>
          )}
          {breakAt !== null && breakMovable && (
            <button className="secondary" onClick={() => void act("setBreakAt", { key: null })}>
              取消中場
            </button>
          )}
          {breakAt === null && breakMovable && (
            <button className="secondary" onClick={() => void act("setBreakAt", { key: total })}>
              中場排在最後
            </button>
          )}
        </div>
      )}
    </section>
  );
}

/** 時間軸卡片的題目 id（從兩階段的出題清單算） */
function idOf(view: AdminView, pos: number): string {
  const it = view.timeline.items.find((x) => x.pos === pos)!;
  return (it.stage === "quiz" ? view.quizList : view.playlist)[it.number - 1];
}
