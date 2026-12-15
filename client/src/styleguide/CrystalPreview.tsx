import { useEffect, useState } from "react";
import { GROUPS, TIMING } from "../../../shared/config.ts";
import { playSound } from "../screen/sound.ts";
import { motionMode } from "../theme/motion.ts";
import { CrystalStage, type CrystalPhase } from "../screen/CrystalDraw.tsx";

const demoTeams = [
  {group: GROUPS[0], mascot: "小水晶", names: ["林小安", "李小晴", "陳小禾"], winner: "李小晴"},
  {group: GROUPS[2], mascot: "小恐龍", names: ["王小山", "許小璇", "黃小石"], winner: "黃小石"},
] as const;
export function CrystalPreview() {
  const [teamIndex, setTeamIndex] = useState(0);
  const [phase, setPhase] = useState<CrystalPhase>("ready");
  const [face, setFace] = useState(0);
  const [run, setRun] = useState(0);
  const [running, setRunning] = useState(false);
  const team = demoTeams[teamIndex];
  const reduce = motionMode() === "reduce";

  useEffect(() => {
    if (!running) return;
    const timers = [
      window.setTimeout(() => { setPhase("snow"); playSound("reveal"); }, 500),
      window.setTimeout(() => { setPhase("glow"); playSound("tick"); }, 2000),
      window.setTimeout(() => { setPhase("jump"); playSound("crystalChime"); }, 2800),
      window.setTimeout(() => { setPhase("landed"); setRunning(false); }, TIMING.rouletteMs),
    ];
    for (let index = 1; index <= 8; index++) {
      timers.push(window.setTimeout(() => {
        setFace(index);
        playSound("rouletteTick");
      }, 500 + index * 155));
    }
    return () => timers.forEach(id => window.clearTimeout(id));
  }, [running, run]);

  function draw(index: number) {
    setTeamIndex(index);
    setFace(0);
    setRun(value => value + 1);
    if (reduce) setPhase("landed");
    else {
      setPhase("wake");
      setRunning(true);
      playSound("reveal");
    }
  }
  return <main className="crystal-preview" data-phase={phase} data-reduce={reduce}>
    <nav><a href="/styleguide?preview=slots">‹ 聖誕拉霸機</a>　<a href="/styleguide?preview=tv-question">復古電視出題 ›</a></nav>
    <CrystalStage key={run} phase={phase} team={team} face={face} teams={demoTeams} />
    <div className="crystal-controls">
      {phase === "all" ? <button onClick={() => { setTeamIndex(0); setPhase("ready"); }}>重新預覽</button> :
        <>
          <button disabled={running} onClick={() => draw(teamIndex)}>{phase === "landed" ? "重播本組" : running ? "抽選中…" : "試播抽代表"}</button>
          {phase === "landed" && (teamIndex + 1 < demoTeams.length ?
            <button onClick={() => draw(teamIndex + 1)}>抽下一組</button> :
            <button onClick={() => { setPhase("all"); playSound("fanfare"); }}>代表集合</button>)}
        </>}
    </div>
  </main>;
}
