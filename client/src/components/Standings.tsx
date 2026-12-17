import { useEffect, useRef, useState } from "react";
import { FieldMascot } from "./FieldMascot.tsx";
import { GROUPS } from "../../../shared/config.ts";
import type { GroupStanding, RoundResult } from "../../../shared/types.ts";
import { groupColor, groupName } from "../groups.ts";
import S from "../content/screen.json";

/** 排行榜動畫的階段（投影用） */
export type StandingsStep = "delta" | "grow" | "reorder" | "reveal";

interface Props {
  standings: GroupStanding[];
  /** 玩家畫面：標出自己的組 */
  highlight?: string;
  /** 地質探勘投影沿用各組吉祥物。 */
  fieldMascots?: boolean;
  /**
   * 選用（投影排行榜）：伺服器送來的本題各組得分與上一輪名次。
   * 給了就播動畫：先照上一輪的名次與分數顯示 → 浮出「本題 +多少」→ 長條長大、分數跳動 → 列滑到新名次。
   * 每一題要重播時，外層換 key 重新掛載。
   */
  lastRound?: RoundResult[] | null;
  /**
   * 選用（投影總結算）：已經揭曉了幾組（由最後一名往上）。
   * 還沒揭曉的列只顯示「？」，名字和分數都藏起來。
   */
  revealed?: number;
  /** 選用：動畫走到某一步時呼叫（投影用來配音效）。overtook = 這一步有組別名次上升 */
  onStep?: (step: StandingsStep, overtook: boolean) => void;
}

/** 動畫時間軸（毫秒） */
const AT_DELTA = 700;
const AT_GROW = 1500;
const AT_REORDER = 2900;
const COUNT_MS = 1000;

function motionReduced() {
  return typeof document !== "undefined" && document.documentElement.dataset.motion === "reduce";
}

const groupOrder = (g: string) => GROUPS.findIndex((x) => x.id === g);

/** 組別排行榜（長條圖） */
export function Standings({ standings, highlight, fieldMascots = false, lastRound, revealed, onStep }: Props) {
  const animated = !!lastRound;
  const staged = animated || revealed !== undefined;
  // 0 = 上一輪；1 = 浮出本題得分；2 = 長條長大；3 = 新名次
  const [stage, setStage] = useState(() => (animated && !motionReduced() ? 0 : 3));
  const onStepRef = useRef(onStep);
  onStepRef.current = onStep;

  const round = new Map((lastRound ?? []).map((r) => [r.group, r]));
  const sorted = [...standings].sort((a, b) => a.rank - b.rank || groupOrder(a.group) - groupOrder(b.group));
  const prevSorted = [...standings].sort(
    (a, b) =>
      (round.get(a.group)?.prevRank ?? a.rank) - (round.get(b.group)?.prevRank ?? b.rank) ||
      groupOrder(a.group) - groupOrder(b.group),
  );
  const overtook = sorted.some((s) => s.rank < (round.get(s.group)?.prevRank ?? s.rank));

  useEffect(() => {
    if (!animated || stage === 3) return;
    const timers = [
      setTimeout(() => {
        setStage(1);
        onStepRef.current?.("delta", false);
      }, AT_DELTA),
      setTimeout(() => {
        setStage(2);
        onStepRef.current?.("grow", false);
      }, AT_GROW),
      setTimeout(() => {
        setStage(3);
        onStepRef.current?.("reorder", overtook);
      }, AT_REORDER),
    ];
    return () => timers.forEach(clearTimeout);
    // 只在掛載時排一次時間軸；中途伺服器更新分數（例如主持人加減分）直接反映在數字上
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 總結算：揭曉的組數變多時通知外層
  const lastRevealed = useRef(revealed);
  useEffect(() => {
    if (revealed !== undefined && lastRevealed.current !== undefined && revealed > lastRevealed.current) {
      onStepRef.current?.("reveal", false);
    }
    lastRevealed.current = revealed;
  }, [revealed]);

  const max = Math.max(1, ...sorted.map((s) => s.total));
  const n = sorted.length;

  return (
    <ol
      className={`standings${staged ? " standings-stage" : ""}${fieldMascots ? " field-standings" : ""}`}
      style={staged ? ({ "--n": n } as React.CSSProperties) : undefined}
    >
      {sorted.map((s, i) => {
        const r = round.get(s.group);
        const delta = r?.delta ?? 0;
        const prevRank = r?.prevRank ?? s.rank;
        const index = stage < 3 ? prevSorted.indexOf(s) : i;
        const hidden = revealed !== undefined && i < n - revealed;
        const shownTotal = stage < 2 ? s.total - delta : s.total;
        const up = stage === 3 && animated && s.rank < prevRank;
        const displayedRank = stage < 3 ? prevRank : s.rank;
        const fill = (revealed !== undefined ? s.total : shownTotal) / max;
        const cls = [
          s.group === highlight ? "me" : "",
          hidden ? "hidden" : revealed !== undefined ? "shown" : "",
          up ? "up" : "",
          revealed !== undefined && !hidden && s.rank === 1 && revealed >= n ? "champ" : "",
        ]
          .filter(Boolean)
          .join(" ");

        if (hidden) {
          return (
            <li key={s.group} className={cls} style={{ "--i": index } as React.CSSProperties}>
              <span className="rank">?</span>
              <span className="name">？？？</span>
              <span className="bar" />
              <span className="total">?</span>
            </li>
          );
        }

        return (
          <li
            key={s.group}
            className={cls || undefined}
            data-field-group={fieldMascots ? s.group : undefined}
            data-field-first={fieldMascots && displayedRank === 1 ? true : undefined}
            data-field-push={fieldMascots && stage === 2 && delta > 0 ? true : undefined}
            style={staged ? ({ "--i": index } as React.CSSProperties) : undefined}
          >
            <span className="rank">
              #{displayedRank}
              {up && <span className="rank-up" aria-label={S.notebook.rankUp} />}
            </span>
            <span className="name" style={staged ? { color: groupColor(s.group) } : undefined}>
              {groupName(s.group)}
            </span>
            <span className="bar" style={fieldMascots ? { "--field-fill": `${fill * 100}%` } as React.CSSProperties : undefined}>
              <span
                style={
                  {
                    "--fill": fill,
                    background: groupColor(s.group),
                  } as React.CSSProperties
                }
              />
              {fieldMascots && <i className="field-runner"><FieldMascot group={s.group} /></i>}
            </span>
            <span className="total">
              {animated ? (
                <CountUp from={s.total - delta} to={s.total} run={stage >= 2} />
              ) : revealed !== undefined ? (
                <CountUp from={0} to={s.total} run />
              ) : (
                s.total.toLocaleString()
              )}
            </span>
            {animated && (
              <span className={`delta${stage >= 1 ? " on" : ""}${delta > 0 ? "" : " zero"}`}>
                +{delta.toLocaleString()}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** 數字從 from 跳到 to（減少動態效果時直接顯示 to） */
function CountUp({ from, to, run }: { from: number; to: number; run: boolean }) {
  const [value, setValue] = useState(run && !motionReduced() ? from : run ? to : from);
  useEffect(() => {
    if (!run) {
      setValue(from);
      return;
    }
    if (motionReduced() || from === to) {
      setValue(to);
      return;
    }
    const start = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / COUNT_MS);
      setValue(Math.round(from + (to - from) * p));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [from, to, run]);
  return <>{value.toLocaleString()}</>;
}
