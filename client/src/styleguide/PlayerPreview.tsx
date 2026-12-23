import { useState } from "react";
import { GROUPS } from "../../../shared/config.ts";
import type { MapPoint } from "../../../shared/scoring.ts";
import type { FinalKind, PlayerView } from "../../../shared/types.ts";
import { FloorMap, type Marker } from "../components/FloorMap.tsx";
import { Standings } from "../components/Standings.tsx";
import { Stereonet } from "../components/Stereonet.tsx";
import { Clinometer, FieldTitle, GeoGuide, Gear } from "../geologist/PlayerGeo.tsx";
import { groupColor, groupName } from "../groups.ts";
import { PlayerRoll, PlayerStar } from "../player/PlayerCredits.tsx";
import { FinaleHandheld } from "../player/FinaleHandheld.tsx";

/**
 * 手機畫面預覽（/styleguide?preview=player）：用假資料把玩家畫面的幾個階段排出來，
 * 加上地質主題的老胡、稱號、傾斜儀、裝備欄。不連伺服器。
 * 玩家畫面的元件沒有對外公開，這裡照 PlayerApp.tsx 的排版（同樣的 class）簡化重畫，
 * 真正的樣子以手機打開 / 為準。
 */
type Step = "lobby" | "sent" | "reveal" | "draw" | "leaderboard" | "final" | "roll" | "star";
const STEPS: { id: Step; name: string }[] = [
  { id: "lobby", name: "大廳" },
  { id: "sent", name: "已送出" },
  { id: "reveal", name: "揭曉" },
  { id: "draw", name: "抽籤中" },
  { id: "leaderboard", name: "排行榜" },
  { id: "final", name: "總結算" },
  { id: "roll", name: "製作名單" },
  { id: "star", name: "專案 QR" },
];

/** 揭曉時要預覽的幾種結果 */
const OUTCOMES = [
  { name: "滿分", score: 5000, floor: "2F" },
  { name: "很準", score: 4300, floor: "2F" },
  { name: "普通", score: 2900, floor: "2F" },
  { name: "差一點", score: 1200, floor: "2F" },
  { name: "很遠", score: 300, floor: "2F" },
  { name: "樓層錯", score: 0, floor: "3F" },
  { name: "沒作答", score: null, floor: null },
] as const;

const ANSWER: MapPoint = { floor: "2F", x: 0.55, y: 0.45 };

function fakeView(step: Step, outcome: (typeof OUTCOMES)[number], finalRevealed: number, finalKind: FinalKind): PlayerView {
  const phase = step === "sent" ? "question" : step === "roll" || step === "star" ? "final" : step;
  const guess: MapPoint | null = outcome.floor ? { floor: outcome.floor, x: 0.48, y: 0.5 } : null;
  const standings = GROUPS.map((g, i) => ({ group: g.id, total: 12000 - i * 1500, rank: i + 1 }));
  return {
    serverNow: Date.now(),
    phase,
    mode: "phone",
    stage: "explore",
    stageTotals: { quiz: 0, explore: 10 },
    quiz: null,
    qIndex: step === "lobby" ? -1 : 2,
    qTotal: 10,
    deadline: null,
    timeLimit: 30,
    practice: false,
    reveal: step === "reveal" ? { answer: ANSWER, answerName: "二樓地質陳列室", explanationImageUrl: null, explanationShown: false, best: [] } : null,
    draws: [],
    standings,
    lastRound: null,
    history: [],
    finalRevealed: phase === "final" ? finalRevealed : 0,
    finalScene: "standings",
    interlude: null,
    stageLobby: false,
    finalKind,
    breakNext: null,
    finale:
      phase === "final" && finalKind === "overall"
        ? standings.map((s) => ({
            ...s,
            explore: s.total - 3000 - (s.group === "y3" ? 500 : 0),
            quiz: 3000,
            adjust: s.group === "y3" ? 500 : 0,
          }))
        : null,
    frozen: false,
    attempt: 0,
    roster: null,
    me: { id: "me", name: "王小明", group: "y3" },
    myGuess: step === "lobby" ? null : guess,
    myScore: step === "reveal" ? outcome.score : null,
    myDistance: null,
    notice: null,
  };
}

export function PlayerPreview() {
  const [step, setStep] = useState<Step>(() => {
    const s = new URLSearchParams(window.location.search).get("step");
    return STEPS.some((x) => x.id === s) ? (s as Step) : "reveal";
  });
  const [o, setO] = useState(1);
  const [finalRevealed, setFinalRevealed] = useState(3);
  const [finalKind, setFinalKind] = useState<FinalKind>("overall");
  const view = fakeView(step, OUTCOMES[o], finalRevealed, finalKind);
  const me = view.me!;

  let body: React.ReactNode;
  switch (step) {
    case "lobby":
      body = (
        <main className="center">
          <h1 className="title">嗨，{me.name}！</h1>
          <p>等待主持人開始遊戲…</p>
          <p className="hint">看前面的投影幕，題目會出現在那裡</p>
          <GeoGuide view={view} phase="lobby" />
        </main>
      );
      break;
    case "sent":
      body = (
        <main className="answering sent">
          <h1 className="title">已送出 ✓</h1>
          <p>
            你猜的是 <strong>2F</strong> 的這裡
          </p>
          <div className="sent-map">
            <FloorMap floor="2F" markers={[{ x: 0.48, y: 0.5, color: groupColor(me.group), kind: "pin" }]} />
          </div>
          <Stereonet label="等待答案揭曉中…" />
          <p className="hint">等其他人作答… 還剩 12 秒</p>
          <GeoGuide view={view} phase="question" />
        </main>
      );
      break;
    case "reveal": {
      const g = view.myGuess;
      const same = g && g.floor === ANSWER.floor;
      const markers: Marker[] = [{ ...ANSWER, color: "var(--color-signal)", kind: "star" }];
      if (g && same) markers.unshift({ x: g.x, y: g.y, color: groupColor(me.group), kind: "pin" });
      body = (
        <main className="answering">
          <h2>正解：二樓地質陳列室</h2>
          <FloorMap
            floor="2F"
            markers={markers}
            line={g && same ? { x1: g.x, y1: g.y, x2: ANSWER.x, y2: ANSWER.y } : null}
          />
          {!g ? (
            <p>這題沒有作答</p>
          ) : !same ? (
            <p>你猜了 {g.floor}，樓層錯了！0 分</p>
          ) : (
            <p className="big-score">{view.myScore?.toLocaleString()} 分</p>
          )}
          <Clinometer view={view} />
          <FieldTitle view={view} />
          <p className="rep-result">大二 的代表 王小明：全組拿到 3,200 分</p>
        </main>
      );
      break;
    }
    case "draw":
      body = (
        <main className="center">
          <h1 className="title">抽籤中…</h1>
          <p>看前面的投影幕！</p>
          <Stereonet label="等待答案揭曉中…" scale={2} />
          <GeoGuide view={view} phase="draw" />
        </main>
      );
      break;
    case "leaderboard":
      body = (
        <main className="center">
          <h2>目前排名</h2>
          <Standings standings={view.standings} highlight={me.group} />
          <GeoGuide view={view} phase="leaderboard" />
        </main>
      );
      break;
    case "final":
      body =
        view.finalKind === "overall" && view.finale ? (
          <FinaleHandheld rows={view.finale} revealed={view.finalRevealed} group={me.group} sound={false} />
        ) : (
          <main className="center">
            <h2>地質探勘結算</h2>
            <Standings standings={view.standings} highlight={me.group} revealed={view.finalRevealed} />
            <GeoGuide view={view} phase="final" />
          </main>
        );
      break;
    // 片尾這兩段直接用玩家畫面的元件
    case "roll":
      body = <PlayerRoll />;
      break;
    case "star":
      body = <PlayerStar />;
      break;
  }

  const hasContext = step === "reveal" || step === "final";

  return (
    <main className="sg-shell" aria-label="手機畫面預覽">
      <div className="sg-shell-stage sg-shell-scroll">
        <div className="page player" key={`${step}-${o}`}>
          <header className="me-bar">
            <span>{me.name}</span>
            <span style={{ color: groupColor(me.group) }}>{groupName(me.group)}</span>
            {view.qIndex >= 0 && !["final", "roll", "star"].includes(step) && (
              <span>
                第 {view.qIndex + 1}/{view.qTotal} 題
              </span>
            )}
            <Gear view={view} />
          </header>
          {body}
        </div>
      </div>

      <nav className="sg-dock" aria-label="預覽控制">
        <a href="/styleguide">‹ 樣式預覽</a>
        <span className="sg-dock-sep" aria-hidden="true" />
        {STEPS.map((s) => (
          <button key={s.id} type="button" className={s.id === step ? "active" : undefined} onClick={() => setStep(s.id)}>
            {s.name}
          </button>
        ))}
        {hasContext && <span className="sg-dock-sep" aria-hidden="true" />}
        {step === "final" && (
          <>
            <button
              type="button"
              className={finalKind === "explore" ? "active" : undefined}
              onClick={() => setFinalKind((k) => (k === "overall" ? "explore" : "overall"))}
            >
              {finalKind === "overall" ? "整場總結算" : "探勘結算"}
            </button>
            <button type="button" onClick={() => setFinalRevealed((n) => (n >= GROUPS.length ? 0 : n + 1))}>
              揭曉下一名（{finalRevealed}/{GROUPS.length}）
            </button>
          </>
        )}
        {step === "reveal" && (
          <select value={o} onChange={(e) => setO(Number(e.target.value))} aria-label="結果">
            {OUTCOMES.map((x, i) => (
              <option key={x.name} value={i}>
                {x.name}
              </option>
            ))}
          </select>
        )}
      </nav>
    </main>
  );
}
