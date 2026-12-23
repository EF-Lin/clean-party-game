import { useEffect, useState } from "react";
import { GROUPS } from "../../../shared/config.ts";
import {
  CrystalStage,
  DRAW_STOPS,
  SHAKE_TICKS,
  type CrystalPhase,
  type CrystalTeam,
} from "../screen/CrystalDraw.tsx";
import { playSound } from "../screen/sound.ts";
import { motionMode } from "../theme/motion.ts";

const ALL_DEMO_TEAMS: readonly CrystalTeam[] = [
  { group: GROUPS[0], mascot: "小水晶", names: ["林小安", "李小晴", "陳小禾", "許書豪", "周芷晴"], winner: "李小晴" },
  { group: GROUPS[1], mascot: "小火山", names: ["張雅婷", "王小明", "鄭家瑜", "謝明哲"], winner: "張雅婷" },
  { group: GROUPS[2], mascot: "小恐龍", names: ["王小山", "許小璇", "黃小石", "林志豪"], winner: "黃小石" },
  { group: GROUPS[3], mascot: "雞爪骨頭標本", names: ["吳佳穎", "劉冠廷", "蔡宜蓁", "洪宇翔"], winner: "吳佳穎" },
  { group: GROUPS[4], mascot: "鸚鵡螺", names: ["曾柏宇", "廖心怡", "賴俊傑", "歐陽克強"], winner: "廖心怡" },
];

/** 酒精知識王抽代表（雪克杯吧台）獨立預覽：/styleguide?preview=crystal */
export function CrystalPreview() {
  const [teamCount, setTeamCount] = useState<2 | 3 | 5>(2);
  const [teamIndex, setTeamIndex] = useState(0);
  const [phase, setPhase] = useState<CrystalPhase>("ready");
  const [face, setFace] = useState(0);
  const [run, setRun] = useState(0);
  const [running, setRunning] = useState(false);
  const teams = ALL_DEMO_TEAMS.slice(0, teamCount);
  const team = teams[teamIndex % teams.length];
  const reduce = motionMode() === "reduce";

  useEffect(() => {
    if (!running) return;
    const timers: number[] = DRAW_STOPS.map(({ at, phase: nextPhase, sound }) =>
      window.setTimeout(() => {
        setPhase(nextPhase);
        if (sound) playSound(sound);
        if (nextPhase === "landed") setRunning(false);
      }, at),
    );
    playSound("shaker", 0.9);
    SHAKE_TICKS.forEach((at, index) => {
      timers.push(
        window.setTimeout(() => {
          setFace(index + 1);
          playSound("shaker", 0.78 + (index / SHAKE_TICKS.length) * 0.22);
        }, at),
      );
    });
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [running, run]);

  function draw(index: number) {
    setTeamIndex(index);
    setFace(0);
    setRun((value) => value + 1);
    if (reduce) {
      setPhase("landed");
      setRunning(false);
    } else {
      setPhase("shake");
      setRunning(true);
    }
  }

  function changeCount(next: 2 | 3 | 5) {
    setTeamCount(next);
    setTeamIndex(0);
    setRunning(false);
    setPhase((p) => (p === "all" ? "all" : "ready"));
  }

  return (
    <main className="sg-shell sg-shell-dark" aria-label="雪克杯抽代表預覽">
      <div className="sg-shell-stage">
        <div className="crystal-preview" data-phase={phase} data-reduce={reduce}>
          <CrystalStage key={run} phase={phase} team={team} face={face} teams={teams} />
        </div>
      </div>

      <nav className="sg-dock" aria-label="預覽控制">
        <a href="/styleguide">‹ 樣式預覽</a>
        <a href="/styleguide?preview=slots">‹ 聖誕拉霸機</a>
        <a href="/styleguide?preview=tv-question">復古電視出題 ›</a>
        <span className="sg-dock-sep" aria-hidden="true" />
        <label>
          組數
          <select value={teamCount} disabled={running} onChange={(e) => changeCount(Number(e.target.value) as 2 | 3 | 5)}>
            <option value={2}>2 組</option>
            <option value={3}>3 組</option>
            <option value={5}>5 組</option>
          </select>
        </label>
        <span className="sg-dock-sep" aria-hidden="true" />
        <button type="button" disabled={running} onClick={() => draw(phase === "all" ? 0 : teamIndex)}>
          {phase === "landed" ? "重播本組" : running ? "抽選中…" : "試播抽代表"}
        </button>
        <button
          type="button"
          disabled={running}
          onClick={() => draw((teamIndex + 1) % teams.length)}
        >
          抽下一組（{(teamIndex % teams.length) + 1}/{teams.length}）
        </button>
        <button
          type="button"
          className={phase === "all" ? "active" : undefined}
          disabled={running}
          onClick={() => {
            setPhase("all");
            playSound("fanfare");
          }}
        >
          代表集合
        </button>
      </nav>
    </main>
  );
}
