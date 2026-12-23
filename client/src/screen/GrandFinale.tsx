import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from "react";
import { GROUPS } from "../../../shared/config.ts";
import type { FinaleRow } from "../../../shared/types.ts";
import { groupMascots } from "../components/FieldMascot.tsx";
import { Geologist } from "../components/Geologist.tsx";
import { PixelIcon, type PixelIconName } from "../components/PixelIcon.tsx";
import { PixelSprite, toSprite } from "../components/PixelSprite.tsx";
import { portraits } from "../components/characterArt.ts";
import { motionMode } from "../theme/motion.ts";
import { playSound } from "./sound.ts";
import S from "../content/screen.json";
import { fill } from "../content/text.tsx";
import "../styleguide/arcadeStandings.css";
import "../styleguide/grandFinale.css";

/** 總結算的一列：伺服器算好的兩關分數、加減分、總分與名次（ScreenView / PlayerView 的 finale） */
export type { FinaleRow };

const digits = new Intl.NumberFormat("zh-TW");
const signed = (n: number) => `${n > 0 ? "+" : "−"}${digits.format(Math.abs(n))}`;

/** 前三名的震源球獎牌（對應地質探勘結算的金／銀／銅海灘球） */
const MEDALS: Record<number, { icon: PixelIconName; color: string }> = {
  1: { icon: "beachballReverse", color: "#ffd24a" },
  2: { icon: "beachballNormal", color: "#c8d0d6" },
  3: { icon: "beachballStrike", color: "#c98a4a" },
};

/** 戴在安全帽上的小聖誕帽（疊在老胡頭上，帽尖往右垂、掛著白色毛球） */
const CAP = toSprite([
  "....oooo.oo.",
  "...orrrro**o",
  "..orrrrrmo*o",
  ".orrrrrrrmoo",
  "o**********o",
  ".oooooooooo.",
]);

/** 固定種子產生像素彩帶，避免每次重新渲染跳動 */
const CONFETTI_COLORS = ["#e0463f", "#3faa5b", "#ffd45a", "#fff5d9", "#91dbc2"];
const CONFETTI_BITS = (() => {
  let seed = 31337;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  return Array.from({ length: 56 }, (_, i) => ({
    left: +(rand() * 100).toFixed(2),
    delay: +(rand() * 1.9).toFixed(2),
    dur: +(2.6 + rand() * 2.2).toFixed(2),
    color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
    size: rand() < 0.32 ? 2 : 1,
  }));
})();

/**
 * 總結算（兩關合計）：沿用酒精知識王的復古街機機台外觀，融入地質探勘結算的揭曉流程與元素：
 * - 由最後一名往上逐名揭曉（並列同時揭曉），未揭曉顯示禮物盒與 ？？？；每揭曉一組敲鼓
 * - 前三名顯示金／銀／銅震源球徽章（同 #1 並列皆為金）
 * - 分數條拆成「地質探勘」「酒精知識王」兩段，有加分時多畫一段「加減分」；扣分在總分旁寫「−500」
 * - 聖誕吉祥物站在分數條尾端；第一名揭曉時顯示冠軍緞帶橫幅、皇冠、聚光燈、彩帶與勝利音效
 * - 右下角放戴著安全帽＋聖誕帽的老胡與 RPG 對話框，隨揭曉進度換台詞
 *
 * rows 依名次排好（第 1 名在最前面）；revealed＝已揭曉幾組（從最後一名算起）。
 */
export function GrandFinaleBoard({ rows, revealed }: { rows: readonly FinaleRow[]; revealed: number }) {
  const title = useId();
  const n = rows.length;
  const shown = Math.min(revealed, n);
  const done = n > 0 && shown >= n;
  const champs = useMemo(() => rows.filter((row) => row.rank === 1), [rows]);
  const max = Math.max(1, ...rows.map((row) => Math.max(0, row.explore) + Math.max(0, row.quiz) + Math.max(0, row.adjust)));
  const hasAdjust = rows.some((row) => row.adjust > 0);
  const reduce = motionMode() === "reduce";

  // 與老胡同步幀數：歡呼（cheer）第 1 幀整個人會往下沉 1 格（bob），小聖誕帽跟著下移才不會飄在半空中
  const [profFrame, setProfFrame] = useState(0);
  useEffect(() => {
    setProfFrame(0);
    if (reduce) return;
    const ms = done ? 260 : 160;
    const t = window.setInterval(() => setProfFrame((f) => (f + 1) % 2), ms);
    return () => window.clearInterval(t);
  }, [done, reduce]);
  const capBob = done && !reduce && profFrame === 1;

  // 每多揭曉一組敲一次鼓；冠軍出來時放勝利音效
  const last = useRef(shown);
  useEffect(() => {
    if (shown > last.current) playSound(shown >= n ? "fanfare" : "drum");
    last.current = shown;
  }, [shown, n]);

  const line = done
    ? fill(S.grandFinale.lines.done, {
        group: champs.map((c) => GROUPS.find((g) => g.id === c.group)?.name).join(S.grandFinale.join),
      })
    : shown === 0
      ? S.grandFinale.lines.first
      : n - shown <= 2
        ? S.grandFinale.lines.top
        : S.grandFinale.lines.next;

  return (
    <section className="gf-stage" aria-labelledby={title} data-done={done} data-reduce={reduce}>
      <div className="gf-cabinet arcade-cabinet">
        <header className="gf-header">
          {done ? (
            <div className="gf-champion" role="status">
              <span className="gf-champion-label">{S.grandFinale.champion}</span>
              <span className="gf-champion-name" id={title}>
                {champs.map((c, i) => (
                  <span key={c.group}>
                    {i > 0 && S.grandFinale.join}
                    <PixelSprite sprite={portraits[groupMascots[c.group]].christmas} />
                    {GROUPS.find((g) => g.id === c.group)?.name}
                  </span>
                ))}
              </span>
            </div>
          ) : (
            <>
              <p>{S.grandFinale.sub}</p>
              <h1 id={title}>{S.grandFinale.title}</h1>
            </>
          )}
        </header>

        <div className="arcade-lights gf-lights" aria-hidden="true">
          {Array.from({ length: 19 }, (_, i) => (
            <i key={i} />
          ))}
        </div>

        <div className="gf-crt">
          <div className="gf-headings">
            <span>{S.arcade.rank}</span>
            <span>{S.arcade.group}</span>
            <ul className="gf-legend" aria-label="分數組成圖例">
              <li data-part="explore">{S.grandFinale.legend.explore}</li>
              <li data-part="quiz">{S.grandFinale.legend.quiz}</li>
              {hasAdjust && <li data-part="adjust">{S.grandFinale.legend.adjust}</li>}
            </ul>
            <span>{S.arcade.total}</span>
          </div>

          <ol className="gf-rows" aria-label={S.grandFinale.label}>
            {rows.map((row, i) => {
              const group = GROUPS.find((g) => g.id === row.group)!;
              const hidden = i < n - shown;
              const champ = done && row.rank === 1;
              const explore = Math.max(0, row.explore);
              const quiz = Math.max(0, row.quiz);
              const bonus = Math.max(0, row.adjust);
              const fillPct = Math.min(100, ((explore + quiz + bonus) / max) * 100);
              const medal = MEDALS[row.rank];

              return (
                <li
                  key={row.group}
                  className="gf-row"
                  data-hidden={hidden}
                  data-champ={champ}
                  aria-hidden={hidden}
                  style={
                    {
                      "--team": group.color,
                      "--explore": `${(explore / max) * 100}%`,
                      "--quiz": `${(quiz / max) * 100}%`,
                      "--adjust": `${(bonus / max) * 100}%`,
                      "--fill": `${fillPct}%`,
                    } as CSSProperties
                  }
                >
                  {hidden ? (
                    <>
                      <strong className="gf-rank">
                        <span className="gf-medal-slot" aria-hidden="true" />?
                      </strong>
                      <span className="gf-name gf-hidden-name">{S.grandFinale.hidden}</span>
                      <div className="gf-track gf-track-hidden" aria-hidden="true">
                        <span className="gf-gift" />
                      </div>
                      <span className="gf-score gf-hidden-score">?</span>
                    </>
                  ) : (
                    <>
                      <strong className="gf-rank">
                        <span className="gf-medal-slot" aria-hidden="true">
                          {medal && <PixelIcon name={medal.icon} scale={2} style={{ color: medal.color }} />}
                        </span>
                        <span>#{row.rank}</span>
                      </strong>
                      <span className="gf-name">{group.name}</span>
                      <div className="gf-track" aria-hidden="true">
                        <div className="gf-bar">
                          {explore > 0 && <i data-part="explore" />}
                          {quiz > 0 && <i data-part="quiz" />}
                          {bonus > 0 && <i data-part="adjust" />}
                        </div>
                        {champ && <span className="gf-spotlight" />}
                        <span className="gf-runner">
                          {champ && <i className="gf-crown" />}
                          <PixelSprite sprite={portraits[groupMascots[row.group]].christmas} />
                        </span>
                      </div>
                      <span className="gf-score">
                        <strong>{digits.format(row.total)}</strong>
                        {row.adjust < 0 && <small>{signed(row.adjust)}</small>}
                      </span>
                    </>
                  )}
                </li>
              );
            })}
          </ol>
        </div>

        {/* 右下角：老胡（安全帽疊聖誕帽）與地質探勘風格 RPG 對話框 */}
        <aside className="gf-host" aria-label="老胡評語">
          <div className="gf-dialog" key={line} aria-live="polite">
            <span className="gf-dialog-speaker">老胡</span>
            <p className="gf-dialog-text">{line}</p>
            <span className="gf-dialog-caret" aria-hidden="true">▼</span>
          </div>
          <div className="gf-professor">
            <Geologist hat="hard" action={done ? "cheer" : "talk"} frame={reduce ? 0 : profFrame} scale={4} />
            <PixelSprite sprite={CAP} scale={4} className="gf-cap" style={capBob ? { transform: "translateY(var(--gf-px))" } : undefined} />
          </div>
        </aside>
      </div>

      {done && !reduce && (
        <div className="gf-confetti" aria-hidden="true">
          {CONFETTI_BITS.map((b, i) => (
            <span
              key={i}
              style={
                {
                  left: `${b.left}%`,
                  background: b.color,
                  animationDelay: `${b.delay}s`,
                  animationDuration: `${b.dur}s`,
                  "--size": b.size,
                } as CSSProperties
              }
            />
          ))}
        </div>
      )}
    </section>
  );
}
