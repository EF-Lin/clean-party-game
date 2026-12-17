import { useEffect, useId, useState, type CSSProperties } from "react";
import { GROUPS, type GroupId } from "../../../shared/config.ts";
import { portraits } from "../components/characterArt.ts";
import { PixelSprite } from "../components/PixelSprite.tsx";
import { playSound } from "./sound.ts";
import { motionMode } from "../theme/motion.ts";
import { SLOT_DURATION_MS } from "../slotTiming.ts";
import { frameFor } from "../styleguide/characterMotion.ts";
import S from "../content/screen.json";
import { fill } from "../content/text.tsx";
import "../styleguide/slots.css";

const teams = ["小水晶", "小火山", "小恐龍", "雞爪骨頭標本", "鸚鵡螺"] as const;
const startSpin = 500;
const steps = 20;
const stopTime = (index: number, count: number) =>
  count === 1 ? 2500 : 2300 + 400 * index / (count - 1);

export function SlotMachine({ groups, animate = false, placeholderCount = 1, onFinished, questionNumber, callToAction = S.slot.callToAction }: {
  groups: readonly GroupId[];
  animate?: boolean;
  placeholderCount?: number;
  onFinished?: () => void;
  questionNumber?: number;
  /** 抽完組後接在組名後面的一句話 */
  callToAction?: string;
}) {
  const title = useId();
  const [play] = useState(() => groups.length > 0 && animate && motionMode() === "full");
  const [phase, setPhase] = useState<"ready" | "cue" | "spin" | "done">(
    () => play ? "cue" : groups.length ? "done" : "ready",
  );
  const winners = groups.map(id => GROUPS.findIndex(group => group.id === id));
  const reels = winners.length ? winners : Array<null>(placeholderCount).fill(null);
  const count = reels.length;

  useEffect(() => {
    if (!play) return;
    const spin = window.setTimeout(() => {
      setPhase("spin");
      playSound("rouletteTick");
    }, startSpin);
    const ticks = Array.from({length: 11}, (_, index) =>
      window.setTimeout(() => playSound("rouletteTick"), 620 + index * 145));
    const clicks = Array.from({length: count}, (_, index) =>
      window.setTimeout(() => playSound("slotStop"), stopTime(index, count)));
    const finish = window.setTimeout(() => {
      setPhase("done");
      playSound("fanfare");
      onFinished?.();
    }, SLOT_DURATION_MS);
    return () => [spin, ...ticks, ...clicks, finish].forEach(id => window.clearTimeout(id));
  }, [count, onFinished, play]);
  const active = phase === "cue" || phase === "spin";
  return <section className="slot-stage" data-phase={phase} aria-labelledby={title}>
    <div className="slot-machine">
      <div className="slot-marquee">
        <h1 id={title}>{S.stage.quiz}</h1>
        <p>{questionNumber === undefined ? S.slot.pick : fill(S.slot.pickNumbered, { n: questionNumber })}</p>
      </div>
      <div className="slot-bulbs" aria-hidden="true">
        {Array.from({length: 14}, (_, i) => <i key={i} />)}
      </div>
      <div className="slot-reels" style={{"--count": count} as CSSProperties} aria-hidden="true">
        {reels.map((winner, i) => (
          <div className="slot-reel" key={i} style={{
            "--spin-ms": `${stopTime(i, count)-startSpin}ms`,
            "--steps": steps,
          } as CSSProperties}>
            {winner === null || phase === "cue" ? <span className="slot-placeholder">？</span> :
              <div className="slot-strip">
                {(phase === "done" ? [winner] :
                  [...Array.from({length: steps}, (_, step) => (step+i*2) % GROUPS.length), winner]).map((team, step) =>
                  <div className="slot-symbol" key={step}>
                    <PixelSprite sprite={portraits[teams[team]].christmas} />
                    <strong style={{color: GROUPS[team].color}}>{GROUPS[team].name}</strong>
                  </div>)}
              </div>}
          </div>
        ))}
      </div>
      <div className="slot-lever" aria-hidden="true"><i /></div>
      <p className="slot-result" aria-live="polite">
        {phase === "done" ? winners.map(i => GROUPS[i].name).join(S.slot.join) + S.slot.gap + callToAction :
          active ? S.slot.spinning : S.slot.waitHost}
      </p>
    </div>
    <div className="slot-host">
      <PixelSprite sprite={frameFor("小岩石", true, phase === "spin" ? 2 : phase === "done" ? 3 : "still")}
        label="小岩石" />
      {phase === "cue" && <span>{S.slot.cue}</span>}
    </div>
    {phase === "done" && play && <div className="slot-confetti" aria-hidden="true">
      {Array.from({length: 20}, (_, i) => <i key={i} style={{
        left: `${7 + i * 4.5}%`, "--drop": `${80+(i%5)*19}px`, "--delay": `${i%4 * 22}ms`,
      } as CSSProperties} />)}
    </div>}
  </section>;
}
