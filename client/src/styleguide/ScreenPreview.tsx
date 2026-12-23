import { Fragment, useEffect, useMemo, useState } from "react";
import { GROUPS, type GroupId } from "../../../shared/config.ts";
import type { FinalKind, FinaleRow, Phase, ScreenView } from "../../../shared/types.ts";
import { GeoLayer } from "../geologist/GeoLayer.tsx";
import { Credits } from "../screen/FinalCredits.tsx";
import { QuestionShow } from "../screen/QuestionShow.tsx";
import { DrawShow } from "../screen/DrawShow.tsx";
import { RevealShow } from "../screen/RevealShow.tsx";
import { BreakCamp } from "../screen/BreakCamp.tsx";
import { MorningCamp } from "../screen/MorningCamp.tsx";
import { FinalShow, LeaderboardShow } from "../screen/StandingsShow.tsx";
import { setBackdropIntensity } from "../theme/backdrop.ts";
import { ExploreStandby } from "../screen/ExploreStandby.tsx";

/**
 * 投影畫面預覽（/styleguide?preview=screen）：用假資料把投影的每個階段排出來，
 * 加上地質主題的 GeoLayer，不用開一場真的遊戲也能看效果。
 * 只「借用」投影畫面的元件來顯示，不會改到它們；不連伺服器。
 * 大廳和抽人是照投影畫面的排版簡化重畫的，真正的樣子以 /screen 為準。
 */
/** standby = 地質探勘每題的待機畫面（出題階段、還沒倒數） */
const PHASES: { id: Phase | "standby"; name: string }[] = [
  { id: "lobby", name: "大廳" },
  { id: "standby", name: "待機" },
  { id: "question", name: "出題" },
  { id: "locked", name: "時間到" },
  { id: "reveal", name: "揭曉" },
  { id: "draw", name: "抽人" },
  { id: "leaderboard", name: "排行榜" },
  { id: "break", name: "中場" },
  { id: "final", name: "總結算" },
];

/** 假的題目照片：灰色方塊寫「題目照片」 */
const PHOTO =
  "data:image/svg+xml," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect width="400" height="300" fill="#556"/><text x="200" y="160" font-size="32" text-anchor="middle" fill="#ccd">題目照片（假）</text></svg>`,
  );

const NAMES = ["王小明", "陳怡君", "林志豪", "黃柏翰", "張雅婷", "李承恩", "吳佳穎", "劉冠廷"];

/** drawn = 抽人時已經抽到第幾組（5 = 代表到齊） */
function fakeView(phase: Phase, qIndex: number, finalRevealed: number, drawn = 3, finalKind: FinalKind = "overall"): ScreenView {
  // 大三這題拿了高分，從第 3 名超車到第 2 名（排行榜會出現「地殼抬升！」）
  const totals: Record<GroupId, number> = { y1: 8200, y2: 12840, y3: 11500, y4: 11050, y5: 6400 };
  const deltas: Record<GroupId, number> = { y1: 1200, y2: 300, y3: 2800, y4: 450, y5: 900 };
  const quizTotals: Record<GroupId, number> = { y1: 3000, y2: 6000, y3: 6000, y4: 3000, y5: 3000 };
  const adjustTotals: Record<GroupId, number> = { y1: 0, y2: 500, y3: 0, y4: 0, y5: -500 };
  const rankOf = (t: Record<GroupId, number>) => {
    const sorted = [...GROUPS].sort((a, b) => t[b.id] - t[a.id]);
    return (g: GroupId) => sorted.findIndex((s) => s.id === g) + 1;
  };
  const prevTotals = Object.fromEntries(GROUPS.map((g) => [g.id, totals[g.id] - deltas[g.id]])) as Record<
    GroupId,
    number
  >;
  const rank = rankOf(totals);
  const prevRank = rankOf(prevTotals);
  const answer = { floor: "2F" as const, x: 0.55, y: 0.45 };
  return {
    serverNow: Date.now(),
    phase,
    mode: "phone",
    stage: "explore",
    stageTotals: { quiz: 0, explore: 10 },
    quiz: null,
    qIndex: phase === "lobby" ? -1 : qIndex,
    qTotal: 10,
    deadline: phase === "question" ? Date.now() + 29_500 : null,
    timeLimit: 30,
    practice: false,
    reveal:
      phase === "reveal"
        ? {
            answer,
            answerName: "二樓地質陳列室",
            note: "門口那顆大大的花崗岩",
            explanationImageUrl: PHOTO.replace(encodeURIComponent("題目照片"), encodeURIComponent("解說圖片")),
            explanationShown: false,
            best: [
              { name: "陳怡君", group: "y3", score: 980, point: { floor: "2F", x: 0.57, y: 0.47 } },
              { name: "王小明", group: "y1", score: 940, point: { floor: "2F", x: 0.51, y: 0.43 } },
              { name: "黃柏翰", group: "y4", score: 905, point: { floor: "2F", x: 0.6, y: 0.4 } },
            ],
          }
        : null,
    draws:
      phase === "reveal"
        ? // 揭曉：五組代表的落點與分數（大四的代表猜錯樓層）
          GROUPS.map((g, i) => {
            const point =
              i === 3
                ? { floor: "3F" as const, x: 0.4, y: 0.5 }
                : { floor: "2F" as const, x: [0.3, 0.62, 0.48, 0, 0.8][i], y: [0.3, 0.62, 0.7, 0, 0.35][i] };
            return {
              seq: 100 + i,
              group: g.id,
              candidates: NAMES,
              winnerId: `rep-${i}`,
              winnerName: NAMES[i % NAMES.length],
              score: i === 3 ? 0 : [620, 900, 760, 0, 480][i],
              winnerPoint: point,
              winnerDistance: i === 3 ? -1 : 40,
              at: Date.now(),
              correct: null,
              credit: null,
            };
          })
        : phase === "draw"
        ? // 抽人：前面幾組早就抽完，最後一組正在敲晶洞（代表到齊時全部都早就抽完）
          GROUPS.slice(0, drawn).map((g, i) => ({
            seq: 200 + i,
            group: g.id,
            candidates: NAMES,
            winnerId: i === 1 ? null : `rep-${i}`,
            // 第 2 組沒人作答，看「（無人作答）」的名牌
            winnerName: i === 1 ? null : NAMES[(i * 3) % NAMES.length],
            score: 0,
            winnerPoint: null,
            winnerDistance: null,
            at: i === drawn - 1 && drawn < GROUPS.length ? Date.now() : Date.now() - 60_000,
            correct: null,
              credit: null,
          }))
        : [],
    standings: GROUPS.map((g) => ({ group: g.id, total: totals[g.id], rank: rank(g.id) })),
    lastRound: GROUPS.map((g) => ({ group: g.id, delta: deltas[g.id], prevRank: prevRank(g.id) })),
    // 假的每題得分（第 2 題作廢），給中場筆記本的「正」字記號用
    history: Array.from({ length: qIndex + 1 }, (_, q) => ({
      key: q,
      stage: "explore" as const,
      qIndex: q,
      voided: q === 1,
      scores: Object.fromEntries(GROUPS.map((g, i) => [g.id, ((q * 7 + i * 13) % 10) * 450 + 300])),
    })),
    finalRevealed: phase === "final" ? finalRevealed : 0,
    finalScene: "standings",
    interlude: null,
    stageLobby: false,
    finalKind,
    breakNext: phase === "break" ? "quiz" : null,
    finale:
      phase === "final" && finalKind === "overall"
        ? (GROUPS.map((g) => ({
            group: g.id,
            explore: totals[g.id] - quizTotals[g.id] - adjustTotals[g.id],
            quiz: quizTotals[g.id],
            adjust: adjustTotals[g.id],
            total: totals[g.id],
            rank: rank(g.id),
          })) satisfies FinaleRow[]).sort((a, b) => a.rank - b.rank)
        : null,
    frozen: false,
    attempt: 0,
    imageUrl: PHOTO,
    groups: GROUPS.map((g, i) => ({ group: g.id, joined: 8 + i, total: 12, answered: phase === "lobby" ? 0 : 3 + i })),
    join: { publicUrl: "https://example.invalid/", lanIp: null, tunnel: "off" },
    guesses: Array.from({ length: 24 }, (_, i) => ({
      group: GROUPS[i % GROUPS.length].id,
      point: { floor: "2F" as const, x: 0.2 + ((i * 37) % 60) / 100, y: 0.2 + ((i * 23) % 60) / 100 },
    })),
  };
}

export function ScreenPreview() {
  // 支援從 /styleguide 直接帶 ?phase=...&kind=...&credits=... 跳到指定畫面
  const [initial] = useState(() => {
    const q = new URLSearchParams(window.location.search);
    const p = q.get("phase");
    const k = q.get("kind");
    const c = q.get("credits");
    return {
      phase: PHASES.some((x) => x.id === p) ? (p as Phase | "standby") : ("leaderboard" as const),
      kind: k === "explore" || k === "overall" ? (k as FinalKind) : ("overall" as const),
      credits: (c === "roll" || c === "farewell" || c === "star" ? c : null) as "roll" | "farewell" | "star" | null,
    };
  });
  const [shown, setPhase] = useState<Phase | "standby">(initial.phase);
  const standby = shown === "standby";
  const phase: Phase = standby ? "question" : shown;
  const [qIndex, setQIndex] = useState(2);
  const [finalRevealed, setFinalRevealed] = useState(0);
  const [finalKind, setFinalKind] = useState<FinalKind>(initial.kind);
  const [run, setRun] = useState(0);
  /** 直接預覽片尾的某一段（正式投影由主持人按「下一步」切換） */
  const [credits, setCredits] = useState<"roll" | "farewell" | "star" | null>(initial.credits);
  // 岩層背景的濃淡跟真正的投影一樣（backdrop.ts 的 INTENSITY.screen）
  useEffect(() => setBackdropIntensity(0.32), []);
  /** 抽人畫面：抽到第幾組（5 = 代表到齊） */
  const [drawn, setDrawn] = useState(3);
  /** 揭曉畫面：主持人按了「顯示本題最佳」 */
  const [best, setBest] = useState(false);
  /** 揭曉畫面：主持人按了「顯示解說圖片」 */
  const [picture, setPicture] = useState(false);
  const baseView = useMemo(
    () => fakeView(phase, qIndex, finalRevealed, drawn, finalKind),
    [phase, qIndex, finalRevealed, drawn, finalKind],
  );
  const view: ScreenView = standby
    ? { ...baseView, deadline: null, imageUrl: null }
    : baseView.reveal
      ? { ...baseView, reveal: { ...baseView.reveal, explanationShown: picture, best: best ? baseView.reveal.best : [] } }
      : baseView;

  let body: React.ReactNode;
  switch (phase) {
    case "lobby":
      body = <MorningCamp groups={view.groups} url="https://example.invalid/" />;
      break;
    case "question":
    case "locked":
      body = standby ? <ExploreStandby view={view} /> : <QuestionShow view={view} clockOffset={0} />;
      break;
    case "reveal":
      body = <RevealShow key={`${qIndex}-${run}`} view={view} />;
      break;
    case "draw":
      body = <DrawShow key={`${drawn}-${run}`} view={view} clockOffset={0} />;
      break;
    case "leaderboard":
      body = <LeaderboardShow key={`${qIndex}-${run}`} view={view} />;
      break;
    case "break":
      body = <BreakCamp view={view} url="https://example.invalid/" joined={view.groups.reduce((n, g) => n + g.joined, 0)} />;
      break;
    case "final":
      body = <FinalShow view={view} showCredits={!credits} />;
      break;
  }

  const showQuestionNum = shown !== "lobby" && shown !== "break" && shown !== "final";
  const canReplay = phase === "reveal" || phase === "draw" || phase === "leaderboard" || credits !== null;
  const hasContext = showQuestionNum || phase === "final" || canReplay;

  return (
    <main className="sg-shell" aria-label="投影畫面預覽">
      <div className="sg-shell-stage">
        {/* 只有內容換 key 重新掛載；GeoLayer 留著，才看得到換畫面時的岩層轉場 */}
        <div className="page screen" data-stage={view.stage}>
          <Fragment key={`${phase}-${qIndex}-${run}`}>{body}</Fragment>
          <GeoLayer view={view} />
          {credits && (
            <div className="geo-layer">
              <Credits key={`${credits}-${run}`} page={credits} />
            </div>
          )}
        </div>
      </div>

      <nav className="sg-dock" aria-label="預覽控制">
        <a href="/styleguide">‹ 樣式預覽</a>
        <span className="sg-dock-sep" aria-hidden="true" />
        {PHASES.map((p) => (
          <button
            key={p.id}
            type="button"
            className={p.id === shown ? "active" : undefined}
            onClick={() => {
              setPhase(p.id);
              if (p.id !== "final") setCredits(null);
            }}
          >
            {p.name}
          </button>
        ))}
        {hasContext && <span className="sg-dock-sep" aria-hidden="true" />}
        {showQuestionNum && (
          <label>
            題號
            <select value={qIndex} onChange={(e) => setQIndex(Number(e.target.value))}>
              {Array.from({ length: 10 }, (_, i) => (
                <option key={i} value={i}>
                  {i + 1}
                </option>
              ))}
            </select>
          </label>
        )}
        {phase === "reveal" && (
          <>
            <button type="button" aria-pressed={picture} onClick={() => setPicture(!picture)}>
              解說圖片
            </button>
            <button type="button" aria-pressed={best} onClick={() => setBest(!best)}>
              本題最佳
            </button>
          </>
        )}
        {phase === "draw" && (
          <select value={drawn} onChange={(e) => setDrawn(Number(e.target.value))} aria-label="抽到第幾組">
            {[1, 2, 3, 4].map((n) => (
              <option key={n} value={n}>
                抽第 {n} 組
              </option>
            ))}
            <option value={5}>代表到齊</option>
          </select>
        )}
        {phase === "final" && (
          <>
            {!credits && (
              <>
                <button
                  type="button"
                  className={finalKind === "explore" ? "active" : undefined}
                  onClick={() => {
                    setFinalKind((k) => (k === "overall" ? "explore" : "overall"));
                    setFinalRevealed(0);
                  }}
                >
                  {finalKind === "overall" ? "整場總結算" : "探勘結算"}
                </button>
                <button type="button" onClick={() => setFinalRevealed((n) => (n >= GROUPS.length ? 0 : n + 1))}>
                  揭曉下一名（{finalRevealed}/{GROUPS.length}）
                </button>
              </>
            )}
            <label>
              片尾
              <select
                value={credits ?? ""}
                onChange={(e) => setCredits((e.target.value || null) as "roll" | "farewell" | "star" | null)}
              >
                <option value="">無</option>
                <option value="roll">製作名單</option>
                <option value="farewell">老胡退休</option>
                <option value="star">專案 QR</option>
              </select>
            </label>
          </>
        )}
        {canReplay && (
          <button type="button" onClick={() => setRun((r) => r + 1)}>
            重播
          </button>
        )}
      </nav>
    </main>
  );
}
