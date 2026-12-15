import { useEffect, useRef, useState } from "react";
import { GROUPS, type GroupId } from "../../../shared/config.ts";
import { groupMascots } from "../components/FieldMascot.tsx";
import { PixelSprite } from "../components/PixelSprite.tsx";
import { portraits, type Character } from "../components/characterArt.ts";
import { auditionSound } from "../screen/sound.ts";
import { frameFor, gestures, poseAt } from "../styleguide/characterMotion.ts";
import { motionMode } from "../theme/motion.ts";
import { buzz } from "./useWakeLock.ts";
import "../styleguide/handheld.css";

const haptics = [[32,40,30,40,30],[30,35,55,35,85],[70,42,70],[18,55,18],[32,32,32,32,32]];

function Mascot({ who, festive, gesture }: {who: Character; festive: boolean; gesture?: {id: number; special: boolean}}) {
  const [tick, setTick] = useState(0);
  const [beat, setBeat] = useState<number | null>(null);
  const reduced = motionMode() === "reduce";
  const gestureId = gesture?.id;
  const special = gesture?.special;
  useEffect(() => {
    if (reduced) return;
    const id = window.setInterval(() => setTick(t => t + 1), 125);
    return () => window.clearInterval(id);
  }, [reduced]);
  useEffect(() => {
    if (gestureId === undefined || reduced) {
      setBeat(null);
      return;
    }
    setBeat(0);
    const limit = special ? 14 : 7;
    let current = 0;
    const id = window.setInterval(() => {
      current++;
      setBeat(current < limit ? current : null);
      if (current >= limit) window.clearInterval(id);
    }, 125);
    return () => window.clearInterval(id);
  }, [gestureId, special, reduced]);
  const pose = reduced ? "still" : beat === null ? poseAt(who, tick) : poseAt(who, beat % 7, true);
  return <PixelSprite sprite={frameFor(who, festive, pose)} label={who} />;
}

export function HandheldScene({ group, festive, picked = false, watching = false, outcome, sound = true }: {
  group: GroupId;
  festive: boolean;
  picked?: boolean;
  watching?: boolean;
  outcome?: boolean | null;
  sound?: boolean;
}) {
  const who = groupMascots[group];
  const [gesture, setGesture] = useState<{ id: number; special: boolean }>();
  const [notice, setNotice] = useState("");
  const taps = useRef({ count: 0, at: 0 });
  const eventId = useRef(0);

  useEffect(() => {
    if (outcome === true) setGesture({ id: ++eventId.current, special: false });
  }, [outcome]);

  function interact() {
    const now = performance.now();
    const count = now - taps.current.at < 650 ? taps.current.count + 1 : 1;
    taps.current = { count: count % 4, at: now };
    const special = count === 4;
    setGesture({ id: ++eventId.current, special });
    setNotice(special ? `發現隱藏動作！${gestures[who]}` : gestures[who]);
    buzz(special ? haptics[GROUPS.findIndex(team => team.id === group)] : 24);
    if (sound) void auditionSound(special ? "reveal" : "dot", .32);
  }

  return <>
    <div className="handheld-scene">
      <span className="handheld-sky" aria-hidden="true" />
      <span className="handheld-scenery" aria-hidden="true" />
      <button type="button" className="handheld-mascot" aria-label={`和${who}互動`} data-wrong={outcome === false}
        onClick={interact}>
        <Mascot key={who} who={who} festive={festive} gesture={gesture} />
      </button>
      {picked && festive && <div className="handheld-host"><PixelSprite sprite={portraits.小岩石.christmas} label="小岩石" /><b>快上台！</b></div>}
      {picked && !festive && <div className="handheld-host"><PixelSprite sprite={portraits.老胡.explore} label="老胡" /></div>}
      {watching && <div className="handheld-seats" aria-hidden="true" />}
    </div>
    <p className="handheld-reaction" role="status">{notice || "點一下吉祥物"}</p>
  </>;
}
