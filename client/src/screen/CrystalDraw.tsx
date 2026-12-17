import { useEffect, useId, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { GROUPS, TIMING } from "../../../shared/config.ts";
import type { DrawResult } from "../../../shared/types.ts";
import { groupMascots } from "../components/FieldMascot.tsx";
import { PixelSprite } from "../components/PixelSprite.tsx";
import { portraits, type Character } from "../components/characterArt.ts";
import { motionMode } from "../theme/motion.ts";
import { frameFor } from "../styleguide/characterMotion.ts";
import { playSound, type SoundName } from "./sound.ts";
import S from "../content/screen.json";
import "../styleguide/crystal.css";

type Team = { group: typeof GROUPS[number]; mascot: Character; names: readonly string[]; winner: string };
export type CrystalPhase = "ready" | "wake" | "snow" | "glow" | "jump" | "landed" | "all";
const flakes = Array.from({length: 32}, (_, i) => ({
  x: (i * 37) % 100,
  y: (i * 23) % 100,
  lag: -(i%11)*.12,
}));



export function CrystalStage({ phase, face, team, teams, nominated = false }: {
  phase: CrystalPhase; face: number; team: Team; teams: readonly Team[];
  /** 這組的代表是推派的：標題改成「推派代表」 */
  nominated?: boolean;
}) {
  const title = useId();
  const showWinner = phase === "jump" || phase === "landed";
  return <section className="crystal-stage" aria-labelledby={title}>
      <header>
        <h1 id="crystal-title">{phase === "all" ? S.draw.allIn : nominated ? S.draw.nominated : S.draw.crystal}</h1>
        {phase !== "all" && <p style={{color: team.group.color}}>{team.group.name}</p>}
      </header>
      {phase === "all" ? <div className="crystal-lineup" style={{"--crystal-teams": teams.length} as CSSProperties}>
        {teams.map(({group, mascot, winner}, i) => (
          <div key={group.id} style={{"--entrance": `${i*140}ms`} as CSSProperties}>
            <PixelSprite sprite={portraits[mascot].christmas} />
            <div className="crystal-name"><small>{group.name}</small><strong>{winner}</strong></div>
          </div>
        ))}
      </div> : <div className="crystal-table" >
        <div className="crystal-host">
          <PixelSprite sprite={frameFor("小岩石", true, !showWinner ? 3 : "still")} label="小岩石" />
        </div>
        <div className="crystal-orb">
          <div className="crystal-glass">
            <i className="crystal-shine" />
            <div className="crystal-flakes" aria-hidden="true">
              {flakes.map(({x,y,lag}, i) => <b key={i} style={{
                left: `${x}%`, top: `${y}%`, animationDelay: `${lag}s`,
              }} />)}
            </div>
            {(phase === "ready" || phase === "wake") && <span className="crystal-question">？</span>}
            {phase === "snow" && <span className="crystal-candidate" aria-hidden="true">{team.names[face % team.names.length] ?? "？"}</span>}
            {phase === "glow" && <PixelSprite className="crystal-silhouette" sprite={portraits[team.mascot].christmas} />}
          </div>
          <div className="crystal-base" />
        </div>
        {showWinner && <div className="crystal-winner">
          <PixelSprite sprite={portraits[team.mascot].christmas} />
          <div className="crystal-name" aria-live="polite"><small>{team.group.name}{nominated ? S.draw.nominatedBy : S.draw.repBy}</small><strong>{team.winner}</strong></div>
        </div>}
      </div>}
  </section>;
}

const stops = [
  { at: 500, phase: "snow", sound: "reveal" },
  { at: 2000, phase: "glow", sound: "tick" },
  { at: 2800, phase: "jump", sound: "crystalChime" },
  { at: TIMING.rouletteMs, phase: "landed", sound: null },
] as const;

/** 推派的代表不抽籤：水晶球直接亮出名字 */
const nominatedStops = [
  { at: 0, phase: "jump", sound: "crystalChime" },
  { at: 900, phase: "landed", sound: null },
] as const;

/** 一次公布好幾組推派的代表：不逐組播，直接到齊 */
const batchStops = [{ at: 0, phase: "landed", sound: null }] as const;
/** 一次公布後多久內打開畫面還會響到齊音效（重新整理時不響） */
const BATCH_SOUND_MS = 1500;

const asTeam = (draw: DrawResult): Team => ({
  group: GROUPS.find(group => group.id === draw.group)!,
  mascot: groupMascots[draw.group],
  names: draw.candidates,
  winner: draw.winnerName ?? S.draw.noMember,
});

export function CrystalDraw({ draw, lineup, clockOffset }: {
  draw: DrawResult; lineup: readonly DrawResult[]; clockOffset: number;
}) {
  const reduce = motionMode() === "reduce";
  const nominated = !!draw.nominated;
  // 伺服器一次公布多組時，公布時間相同
  const batch = nominated && lineup.filter(d => d.nominated && d.at === draw.at).length > 1;
  const schedule: readonly { at: number; phase: CrystalPhase; sound: SoundName | null }[] =
    batch ? batchStops : nominated ? nominatedStops : stops;
  const [offset] = useState(clockOffset);
  const [phase, setPhase] = useState<CrystalPhase>(() => {
    const elapsed = Date.now() + offset - draw.at;
    return reduce ? "landed" : [...schedule].reverse().find(stop => elapsed >= stop.at)?.phase ?? "wake";
  });
  const [face, setFace] = useState(0);
  useEffect(() => {
    if (reduce) return;
    const elapsed = Math.max(0, Date.now() + offset - draw.at);
    const timers = schedule.filter(stop => stop.at > elapsed).map(({at, phase, sound}) =>
      window.setTimeout(() => {
        setPhase(phase);
        if (sound) playSound(sound);
      }, at - elapsed));
    // 抽籤才有候選人名字輪流閃過
    for (let index = 1; index <= 8 && !nominated; index++) {
      const at = 500 + index * 155;
      if (at > elapsed) timers.push(window.setTimeout(() => {
        setFace(index);
        playSound("rouletteTick");
      }, at - elapsed));
    }
    return () => timers.forEach(timer => window.clearTimeout(timer));
  }, [offset, draw.at, reduce, nominated, schedule]);

  const ready = phase === "landed" && lineup.length > 0;
  const wasReady = useRef(ready && !(batch && Date.now() + offset - draw.at < BATCH_SOUND_MS));
  useEffect(() => {
    if (ready && !wasReady.current) playSound("fanfare");
    wasReady.current = ready;
  }, [ready]);
  return <main className="crystal-preview quiz-projection" data-phase={ready ? "all" : phase} data-reduce={reduce}>
    <CrystalStage phase={ready ? "all" : phase} team={asTeam(draw)} face={face} teams={lineup.map(asTeam)} nominated={nominated} />
  </main>;
}
