import { useEffect, useState } from "react";
import { PixelSprite, toSprite } from "../components/PixelSprite.tsx";
import { playSound } from "./sound.ts";
import { motionMode } from "../theme/motion.ts";
import { characterRows, portraits } from "../components/characterArt.ts";
import { seated } from "./StudyRoom.tsx";
import S from "../content/screen.json";
import "../styleguide/handoff.css";

const companions = ["小水晶", "小火山", "小恐龍", "雞爪骨頭標本", "鸚鵡螺"] as const;
const scenes = ["clear", "bow", "return", "gear", "trail", "explore"] as const;
const timeline = [0, 1850, 3900, 5600, 7800, 10400];
type Scene = typeof scenes[number];

/**
 * 老胡背上背包的樣子（正面站姿）：
 * - 背包在身體「後面」：先畫背包、再把老胡疊上去，所以包身只從他右肩後面（畫面左邊）露出一截
 * - 小岩石從包口探出頭，包蓋壓住它的下半身
 * - 胸前兩條肩帶（沿著外套原本的陰影線）加一條胸扣帶，看得出是背在身上
 */
function drawProfessorWithPack() {
  const professor = characterRows("老胡", false);
  const W = 27;
  const X = 4; // 老胡往右挪 4 格，左邊留給背包
  const rows = professor.map(() => Array<string>(W).fill("."));
  function paint(x: number, y: number, pixels: string[]) {
    pixels.forEach((row, dy) => [...row].forEach((color, dx) => {
      if (color !== ".") rows[y + dy][x + dx] = color;
    }));
  }
  // 1. 小岩石（在包裡，只露出頭和眼睛）
  paint(2, 5, [
    "..ooo..",
    ".ouuuo.",
    "ouonono",
    "onnnnNo",
  ]);
  // 2. 大登山包：帆布包蓋（淺褐）壓住小岩石的下半身，下面是皮革包身和兩個側袋，扣環是金色
  paint(2, 9, [
    "ooooooooo",
    "otttttTTo",
    "otttttTTo",
    "oTTTaTTTo",
    "ooooooooo",
    "owwwwwwWo",
    "owwwwwwWo",
    "owoooowWo",
    "owwwwwwWo",
    "owoooowWo",
    "owwwwwwWo",
    "oWWWWWWWo",
    ".ooooooo.",
  ]);
  // 3. 老胡疊在背包前面（背包大部分被身體擋住）
  paint(X, 0, professor);
  // 4. 胸前的兩條肩帶（從肩膀跨過來，沿著外套陰影線）與胸扣帶
  for (let y = 16; y <= 21; y++) {
    rows[y][X + 7] = "W";
    rows[y][X + 14] = "W";
  }
  for (let x = 8; x <= 13; x++) rows[19][X + x] = x === 10 ? "g" : "W";
  return toSprite(rows.map(row => row.join("")));
}

export const professorWithPack = drawProfessorWithPack();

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
        {scene === "explore" ? <><p>{S.handoff.stage2}</p><h1>{S.stage.explore}</h1></> :
          scene === "clear" ? <><p>{S.stage.quiz}</p><h1>{S.handoff.clear}</h1></> : null}
      </header>
      <div className="handoff-professor">
        <PixelSprite sprite={ready ? professorWithPack : seated}
          label={ready ? "老胡背著背包、手拿地質鎚，小岩石從包口探頭" : "坐在壁爐旁喝紅酒的老胡"} />
        {scene === "trail" && <span className="handoff-sign">{S.handoff.go}</span>}
      </div>
      {scene === "gear" && <div className="handoff-table" role="img" aria-label="桌上的紅酒杯與聖誕帽"><i /><b /></div>}
      {!ready && <div className="handoff-rock">
        <PixelSprite sprite={portraits.小岩石.christmas} label="小岩石" />
        {scene === "bow" && <span className="handoff-sign">{S.handoff.thanks}</span>}
      </div>}
      <div className="handoff-companions" aria-label="五組吉祥物">
        {companions.map((who, index) => <div key={who} style={{animationDelay: `${index * 85}ms`}}>
          <PixelSprite sprite={ready ? portraits[who].explore : portraits[who].christmas} label={who} />
        </div>)}
      </div>
  </section>;
}
