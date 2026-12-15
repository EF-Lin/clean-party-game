import { useEffect, useState } from "react";
import { PixelSprite, toSprite } from "../components/PixelSprite.tsx";
import { playSound } from "./sound.ts";
import { motionMode } from "../theme/motion.ts";
import { characterRows, portraits } from "../components/characterArt.ts";
import { seated } from "./StudyRoom.tsx";
import "../styleguide/handoff.css";

const companions = ["小水晶", "小火山", "小恐龍", "雞爪骨頭標本", "鸚鵡螺"] as const;
const scenes = ["clear", "bow", "return", "gear", "trail", "explore"] as const;
const timeline = [0, 1850, 3900, 5600, 7800, 10400];
type Scene = typeof scenes[number];

// 包身在老胡背後，包口遮住小岩石的下緣，肩帶覆在外套上。
function drawProfessorWithPack() {
  const professor = characterRows("老胡", false);
  const rows = professor.map(() => Array<string>(26).fill("."));
  function paint(x: number, y: number, pixels: string[]) {
    pixels.forEach((row, dy) => [...row].forEach((color, dx) => {
      if (color !== ".") rows[y + dy][x + dx] = color;
    }));
  }
  paint(2, 10, ["..ooo..", ".ouuNo.", "ounnnNo", "ononono", "onnonNo", "onnnnNo", ".ooooo."]);
  paint(0, 15, [
    ".ooooooooo.",
    "owwwwwWWWWo",
    "owwwwwWWWWo",
    "oWWWWwWWWWo",
    "oWWWawWWWWo",
    "oWWWWwWWWWo",
    ".ooooooooo.",
  ]);
  paint(4, 0, professor);
  paint(9, 16, [".W", ".wW", "..Ww", "...W"]);
  return toSprite(rows.map(row => row.join("")));
}

const professorWithPack = drawProfessorWithPack();

export function useHandoff(run: number, skip: boolean) {
  const reduced = motionMode() === "reduce";
  const [scene, setScene] = useState<Scene>("clear");
  const active = run > 0 && !skip && !reduced;
  useEffect(() => {
    if (!active) return;
    setScene("clear");
    const timers = [window.setTimeout(() => playSound("fanfare"), 0),
      ...scenes.slice(1).map((next, index) => window.setTimeout(() => {
        setScene(next);
        if (next === "gear") playSound("join");
        if (next === "explore") playSound("reveal");
      }, timeline[index + 1]))];
    return () => timers.forEach(timer => window.clearTimeout(timer));
  }, [active, run]);
  return skip || (run > 0 && reduced) ? "explore" : scene;
}

export function HandoffProjection({ onFinish }: { onFinish: () => void }) {
  const scene = useHandoff(1, false);
  useEffect(() => {
    if (scene !== "explore") return;
    const timer = window.setTimeout(onFinish, 1400);
    return () => window.clearTimeout(timer);
  }, [scene, onFinish]);
  return <div className="handoff-preview handoff-projection"><HandoffStage scene={scene} /></div>;
}

export function HandoffStage({ scene }: { scene: Scene }) {
  const outdoors = scene === "trail" || scene === "explore";
  const ready = scene === "gear" || outdoors;
  return <section className="handoff-stage" data-scene={scene} aria-label="酒精知識王與地質探勘的交接">
      <div className="handoff-background" data-outdoors={outdoors} aria-hidden="true">
        {outdoors ? <><i className="handoff-moon" /><i className="handoff-hills" /><i className="handoff-road" /></> :
          <><i className="handoff-window" /><i className="handoff-hearth" /><i className="handoff-floor" /></>}
      </div>
      <header className="handoff-heading" aria-live="polite">
        {scene === "explore" ? <><p>STAGE 2</p><h1>地質探勘</h1></> :
          scene === "clear" ? <><p>酒精知識王</p><h1>STAGE 1 CLEAR!</h1></> : null}
      </header>
      <div className="handoff-professor">
        <PixelSprite sprite={ready ? professorWithPack : seated}
          label={ready ? "老胡背著背包、手拿地質鎚，小岩石從包口探頭" : "坐在壁爐旁喝紅酒的老胡"} />
        {scene === "trail" && <span className="handoff-sign">Allez！該出發了。</span>}
      </div>
      {scene === "gear" && <div className="handoff-table" role="img" aria-label="桌上的紅酒杯與聖誕帽"><i /><b /></div>}
      {!ready && <div className="handoff-rock">
        <PixelSprite sprite={portraits.小岩石.christmas} label="小岩石" />
        {scene === "bow" && <span className="handoff-sign">謝謝大家！</span>}
      </div>}
      <div className="handoff-companions" aria-label="五組吉祥物">
        {companions.map((who, index) => <div key={who} style={{animationDelay: `${index * 85}ms`}}>
          <PixelSprite sprite={ready ? portraits[who].explore : portraits[who].christmas} label={who} />
        </div>)}
      </div>
  </section>;
}
