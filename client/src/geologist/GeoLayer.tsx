import { useEffect, useRef, useState } from "react";
import type { GroupStanding, RoundResult, ScreenView } from "../../../shared/types.ts";
import { CyclingDialog } from "../components/DialogBox.tsx";
import { Geologist, type GeologistAction } from "../components/Geologist.tsx";
import { iconRows } from "../components/PixelIcon.tsx";
import { PixelSprite, spriteDataUrl, toSprite } from "../components/PixelSprite.tsx";
import { groupColor, groupName } from "../groups.ts";
import { setBackdropMap, setBackdropStructure } from "../theme/backdrop.ts";
import { motionMode } from "../theme/motion.ts";
import { useTheme } from "../theme/theme.ts";
import { GeoCameos } from "./GeoCameo.tsx";
import { GeoScatter } from "./GeoScatter.tsx";
import { LINES, STRUCTURES, structureFor } from "./lines.ts";
import S from "../content/screen.json";
import { fill } from "../content/text.tsx";

/**
 * 投影上的「地質探勘」RPG 圖層：疊在投影畫面上，只在地質主題時出現（聖誕主題什麼都不畫）。
 * 樣式在 theme/themes.css 的「GeoLayer」段落。
 *
 * 只讀伺服器送來的 ScreenView，不做任何計算或抽籤：
 * - 第 N 題＝往下挖到第 N 層：背景換成這一層的構造；出題一開始跳出關卡卡「第 3 層｜逆衝斷層帶」，
 *   老胡快走經過；之後標題列一直標著這一層
 * - 換畫面時：岩層由上往下刷過去（岩層轉場）
 * - 大廳：老胡站在左下角招呼大家（不蓋住 QR code）
 * - 排行榜（野外營地）：左邊地層柱標出挖到第幾層、左下角營火帳篷；名次有人往上爬時跳出
 *   「地殼抬升！規模 X.X 地震！」；前三名旁邊掛海灘球徽章；老胡在右下角說話
 * - 總結算：用紙本地質圖、地層柱與標本箱襯托排名；冠軍揭曉時打開標本箱。
 * - 出題、揭曉、抽人時不畫老胡，免得擋到照片和地圖（抽人動畫本身就有老胡）
 * - 每個畫面都會不定時看到老胡從邊緣快走、衝刺、探頭（GeoCameo.tsx），但是在內容後面，不擋資訊
 *
 * 遊戲分兩個階段：酒精知識王（stage = "quiz"，聖誕風格）與地質探勘（stage = "explore"）。
 * 知識王階段一律不畫；題號 qIndex 是「該階段的第幾題」，判斷換題要用「階段＋題號」。
 */
/** stage 是新版伺服器才有的欄位；舊版沒有時當作地質探勘 */
const stageOf = (view: ScreenView | null) => view?.stage ?? "explore";

export function GeoLayer({ view }: { view: ScreenView | null }) {
  const theme = useTheme();
  const stage = stageOf(view);
  // 整場總結算改用新版聖誕夜排行板（GrandFinale.tsx），不疊地質探勘的 RPG 圖層與地質圖背景
  const grandFinale = view?.phase === "final" && view.finalKind === "overall" && view.finale !== null;
  // 地質探勘大廳改用清晨探勘營地（MorningCamp.tsx），內含老胡與對話框，不再疊原本的左下角老胡與隨機出場
  const morningCamp = view?.phase === "lobby" && stage === "explore";
  const geology = theme === "geology" && stage !== "quiz" && !grandFinale && !morningCamp;
  const qIndex = view?.qIndex ?? -1;
  const qTotal = view?.qTotal ?? 0;
  const phase = view?.phase ?? null;

  // 背景的構造跟著題號換；標題列的「第 N 層｜構造」用 CSS 變數交給 themes.css
  useEffect(() => {
    const root = document.documentElement.style;
    if (!geology || qIndex < 0) {
      root.removeProperty("--geo-layer");
      return;
    }
    const kind = structureFor(qIndex, qTotal);
    setBackdropStructure(kind);
    root.setProperty("--geo-layer", JSON.stringify(fill(S.geo.layerTag, { n: qIndex + 1, name: STRUCTURES[kind].name })));
  }, [geology, qIndex, qTotal]);

  // 總結算時背景換成紙本地質圖
  useEffect(() => {
    setBackdropMap(geology && phase === "final");
  }, [geology, phase]);

  // 排行榜前三名的海灘球徽章：CSS 背景圖要用 data URL，顏色先在這裡算好
  useEffect(() => {
    if (geology) setBadges();
  }, [geology]);

  // 換畫面時播一次岩層轉場（第一次打開畫面不播）；從知識王換到地質探勘也算換畫面
  const [wipe, setWipe] = useState(0);
  const screenKey = phase ? `${stage}-${phase}` : null;
  const lastScreen = useRef(screenKey);
  useEffect(() => {
    if (lastScreen.current && screenKey && lastScreen.current !== screenKey && motionMode() !== "reduce") {
      setWipe((n) => n + 1);
    }
    lastScreen.current = screenKey;
  }, [screenKey]);

  if (!geology || !view) return null;

  let content: React.ReactNode = null;
  switch (view.phase) {
    case "question":
      content = <StageCard key={`${stage}-${view.qIndex}`} view={view} />;
      break;
    case "leaderboard":
      content = <Camp key={`${stage}-${view.qIndex}`} view={view} />;
      break;
    case "final":
      content = <Core view={view} />;
      break;
  }
  return (
    <>
      {/* 散落的礦物、化石、工具：每換一個畫面重新撒（在內容後面） */}
      <GeoScatter screenKey={`${stage}-${view.phase}-${view.qIndex}`} />
      {/* 老胡隨機出場：越後面的題目越常出現。快走、衝刺在前面（只走上下邊緣）；
          探頭在內容後面；斜切穿過正中間，作答倒數時不會 */}
      <GeoCameos
        active
        allowFront={view.phase !== "question" && view.phase !== "locked"}
        progress={view.phase === "final" ? 1 : view.qTotal > 1 ? Math.max(0, view.qIndex) / (view.qTotal - 1) : 0}
      />
      <div className={`geo-layer geo-${view.phase}`}>
        {content}
        {wipe > 0 && <div key={`wipe-${wipe}`} className="geo-wipe" />}
      </div>
    </>
  );
}

/** 海灘球徽章（第 1～3 名：金、銀、銅），存成 CSS 變數 --bb-1～3 */
function setBadges() {
  const root = document.documentElement.style;
  const balls = [
    ["beachballReverse", "#ffd24a"],
    ["beachballNormal", "#c8d0d6"],
    ["beachballStrike", "#c98a4a"],
  ] as const;
  balls.forEach(([name, color], i) => root.setProperty(`--bb-${i + 1}`, spriteDataUrl(iconRows(name), { "#": color })));
}

/** 老胡＋對話框，固定在畫面的一個角落 */
function Guide({ side, action, lines, start = 0 }: {
  side: "left" | "right";
  action: GeologistAction;
  lines: readonly string[];
  start?: number;
}) {
  return (
    <div className={`geo-guide ${side}`}>
      <Geologist action={action} flip={side === "right"} className="geo-guide-sprite" />
      <CyclingDialog lines={lines} start={start} portrait={false} className="geo-guide-dialog" />
    </div>
  );
}

/* ───── 出題：關卡開場卡 ───── */

/** 關卡卡停留多久（毫秒）；只在剛出題時播，中途重新整理就不播，免得擋住照片 */
const STAGE_MS = 1900;

function StageCard({ view }: { view: ScreenView }) {
  const [show, setShow] = useState(
    () => view.deadline === null || view.deadline - view.serverNow > (view.timeLimit - 3) * 1000,
  );
  useEffect(() => {
    if (!show) return;
    const t = setTimeout(() => setShow(false), STAGE_MS);
    return () => clearTimeout(t);
  }, [show]);
  if (!show) return null;
  const kind = structureFor(view.qIndex, view.qTotal);
  return (
    <div className="geo-stage">
      <div className="geo-stage-card">
        <span className="geo-stage-no">{fill(S.geo.layer, { n: view.qIndex + 1 })}</span>
        <strong>{STRUCTURES[kind].name}</strong>
      </div>
      <div className="geo-stage-walker">
        <Geologist action="walk" scale={4} />
      </div>
    </div>
  );
}

/* ───── 排行榜：野外營地 ───── */

/** Standings.tsx 的排行榜動畫在這個時間點把列滑到新名次（毫秒），「地殼抬升」跟著它出現 */
const REORDER_AT = 2900;

/** 有沒有組別名次往上爬，和這次地震的「規模」（越多組、爬越多名、得分越高，規模越大） */
function quake(standings: GroupStanding[], lastRound: RoundResult[] | null) {
  if (!lastRound) return null;
  const rank = new Map(standings.map((s) => [s.group, s.rank]));
  let jump = 0;
  let climbers = 0;
  for (const r of lastRound) {
    const now = rank.get(r.group);
    if (now !== undefined && now < r.prevRank) {
      climbers++;
      jump = Math.max(jump, r.prevRank - now);
    }
  }
  if (!climbers) return null;
  const maxDelta = Math.max(0, ...lastRound.map((r) => r.delta));
  const m = Math.min(9.5, 4 + 1.1 * jump + 0.4 * (climbers - 1) + Math.log10(1 + maxDelta) / 2);
  return m.toFixed(1);
}

function Camp({ view }: { view: ScreenView }) {
  const magnitude = quake(view.standings, view.lastRound);
  const [shaken, setShaken] = useState(motionMode() === "reduce");
  useEffect(() => {
    if (!magnitude || shaken) return;
    const t = setTimeout(() => setShaken(true), REORDER_AT);
    return () => clearTimeout(t);
    // 每一題的排行榜只播一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const lines = magnitude ? LINES.leaderboard : LINES.leaderboard.slice(1);
  return (
    <>
      <StrataColumn done={view.qIndex + 1} total={view.qTotal} />
      <CampSite />
      {magnitude && shaken && (
        <div className="geo-quake">
          <strong>{S.geo.uplift}</strong>
          <span>{fill(S.geo.quake, { magnitude })}</span>
        </div>
      )}
      <Guide side="right" action={magnitude && shaken ? "cheer" : "talk"}
        lines={lines} start={magnitude ? 0 : Math.abs(view.qIndex)} />
    </>
  );
}

/**
 * 帳篷：斜前方看過去的 A 字帳。左邊是正面（亮邊 j、紅色帆布），右邊是屋頂側面（暗紅，斜向縫線），
 * 頂端露出營柱，兩側拉著營繩（t）釘在地上（W）。
 * TENT 門簾拉上（清晨），TENT_OPEN 門簾半開、透出帳篷裡的燈光（夜晚營地、排行榜）。
 */
export const TENT = toSprite([
  "...........W............W.........",
  "...........W......ooooooo.........",
  "...........ooooooommmmWmot........",
  "..........omommmWmmmmmmWmo........",
  ".........ojjrommWmmmmmmWmmo.......",
  "........tojjrommmWmmmmmmWmot......",
  "........ojjmrrommWmmmmmmWmot......",
  ".......ojjrmrrrommWmmmmmmWmot.....",
  "......tojjrorrrommWmmmmmmWmmo.....",
  ".....tojjrrorrrrommWmmmmmmWmot....",
  ".....ojjrrmomrrrromWmmmmmmWmo.t...",
  "....tojjrrmomrrrrommWmmmmmmWmot...",
  "...tojjrrmmommrrrromWmmmmmmWmmot..",
  "..tojjrrrmmommrrrrromWmmmmmmWmo.t.",
  "..tojjrrmmmommmrrrromWmmmmmmWmo.t.",
  ".tojjrrrmmmommmrrrrromWmmmoooooo.W",
  "W.oooooooooooooooooooooooo.......W",
  "W.................................",
]);
export const TENT_OPEN = toSprite([
  "...........W............W.........",
  "...........W......ooooooo.........",
  "...........ooooooommmmWmot........",
  "..........omommmWmmmmmmWmo........",
  ".........ojjrommWmmmmmmWmmo.......",
  "........tojjrommmWmmmmmmWmot......",
  "........ojjmrrommWmmmmmmWmot......",
  ".......ojjrmrrrommWmmmmmmWmot.....",
  "......tojjryrrrommWmmmmmmWmmo.....",
  ".....tojjrryrrrrommWmmmmmmWmot....",
  ".....ojjrrmyymrrromWmmmmmmWmo.t...",
  "....tojjrrmyymrrrommWmmmmmmWmot...",
  "...tojjrrmyyyymrrromWmmmmmmWmmot..",
  "..tojjrrrmyyyymrrrromWmmmmmmWmo.t.",
  "..tojjrrmmyyaaamrrromWmmmmmmWmo.t.",
  ".tojjrrrmyyyaaamrrrromWmmmoooooo.W",
  "W.oooooooooooooooooooooooo.......W",
  "W.................................",
]);

/** 營火：兩格火焰輪流 */
export const FIRE = [
  ["....y.....", "...yay....", "..yaray.y.", "..yarray..", "...yrry...", "..oWwwWo..", ".owWwwWwo.", "oooooooooo"],
  [".....y....", "..y.yay...", "...yaray..", "..yarray..", "...yrry...", "..oWwwWo..", ".owWwwWwo.", "oooooooooo"],
].map(toSprite);

function CampSite() {
  const [f, setF] = useState(0);
  useEffect(() => {
    if (motionMode() === "reduce") return;
    const t = setInterval(() => setF((n) => n + 1), 220);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="geo-camp">
      <PixelSprite sprite={TENT_OPEN} scale={4} />
      <PixelSprite sprite={FIRE[f % 2]} scale={6} className="geo-camp-fire" />
    </div>
  );
}

/* ───── 總結算：地心、標本箱、片尾 ───── */

function Core({ view }: { view: ScreenView }) {
  const n = view.standings.length;
  const done = view.finalRevealed >= n;

  // 冠軍揭曉前只講「來看結果」，不提早說出誰贏
  const lines = done ? LINES.final.slice(1) : [LINES.final[0], LINES.final[1]];
  return (
    <>
      <StrataColumn done={view.qTotal} total={view.qTotal} core />
      <SpecimenChest open={done} />
      <Guide key={String(done)} side="right" action={done ? "cheer" : "idle"}
        lines={lines} start={done ? view.qTotal : 0} />
    </>
  );
}

/** 標本箱：冠軍揭曉前關著，揭曉時打開、裡面的礦物閃閃發光 */
const CHEST_CLOSED = toSprite([
  "................",
  "..oooooooooooo..",
  ".owwwwwwwwwwwwo.",
  "owwWwwwwwwwwWwwo",
  "oWWWWWWWWWWWWWWo",
  "oooooooaaooooooo",
  "owwwwwwaAwwwwwwo",
  "owwWwwwaawwwWwwo",
  "owwWwwwwwwwwWwwo",
  "owwWwwwwwwwwWwwo",
  "oWWWWWWWWWWWWWWo",
  "oooooooooooooooo",
]);
const CHEST_OPEN = toSprite([
  "..oooooooooooo..",
  ".oWWWWWWWWWWWWo.",
  ".owwwwwwwwwwwwo.",
  "..oooooooooooo..",
  "..q.p..x..a.q...",
  ".oqcpxxpaacqqpo.",
  "oooooooaaooooooo",
  "owwwwwwaAwwwwwwo",
  "owwWwwwaawwwWwwo",
  "owwWwwwwwwwwWwwo",
  "oWWWWWWWWWWWWWWo",
  "oooooooooooooooo",
]);

function SpecimenChest({ open }: { open: boolean }) {
  return (
    <div className={`geo-chest${open ? " open" : ""}`}>
      <PixelSprite sprite={open ? CHEST_OPEN : CHEST_CLOSED} scale={6} />
      {open && (
        <span className="geo-chest-sparks">
          <i />
          <i />
          <i />
          <i />
        </span>
      )}
    </div>
  );
}

/* ───── 地層柱：每一題一層，越下面越深；挖完的層亮起來，最底下是地心 ───── */

function StrataColumn({ done, total, core = false }: { done: number; total: number; core?: boolean }) {
  const layers = Array.from({ length: Math.max(1, total) }, (_, i) => i);
  return (
    <div className="geo-column">
      <span className="geo-column-label">{S.geo.surface}</span>
      <ol>
        {layers.map((i) => (
          <li
            key={i}
            className={i < done ? "dug" : undefined}
            style={{ "--strata": `var(--color-strata-${(i % 5) + 1})` } as React.CSSProperties}
          >
            {i === done - 1 && !core && <span className="geo-column-here" aria-hidden="true" />}
          </li>
        ))}
        <li className={`geo-column-core${core ? " dug" : ""}`}>{core && <span className="geo-column-here" aria-hidden="true" />}</li>
      </ol>
      <span className="geo-column-label">{S.geo.core}</span>
    </div>
  );
}
