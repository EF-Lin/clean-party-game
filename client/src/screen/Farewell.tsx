import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { AUDIO } from "../../../shared/config.ts";
import { names, portraits } from "../components/characterArt.ts";
import { PixelSprite } from "../components/PixelSprite.tsx";
import { CREDIT_FAREWELL } from "../geologist/credits.ts";
import { motionMode } from "../theme/motion.ts";
import { FarewellScenery } from "../styleguide/FarewellScenery.tsx";
import { arrangements, renderTheme } from "../styleguide/themeMusic.ts";
import { playSoundTrack, unlockSound } from "./sound.ts";
import "../styleguide/farewell.css";

const beatMs = 60_000 / arrangements.farewell.bpm;
const goodbyeMs = 5 * beatMs;
const walkMs = 18 * beatMs;
type Scene = "ready" | "goodbye" | "walk" | "credits";

export function useFarewellPlayback() {
  const [scene, setScene] = useState<Scene>("ready");
  const [playing, setPlaying] = useState(false);
  const [audioUnavailable, setAudioUnavailable] = useState(false);
  const cleanup = useRef<(() => void) | null>(null);
  const reduced = motionMode() === "reduce";

  const stop = useCallback(() => {
    cleanup.current?.();
    cleanup.current = null;
  }, []);

  useEffect(() => stop, [stop]);

  const finish = useCallback(() => {
    stop();
    setScene("credits");
    setPlaying(false);
  }, [stop]);

  const start = useCallback((fromGesture = false) => {
    stop();
    setAudioUnavailable(false);
    setPlaying(true);
    setScene(reduced ? "credits" : "goodbye");

    const timers = [window.setTimeout(finish, 32 * beatMs + 850)];
    if (!reduced) {
      timers.push(
        window.setTimeout(() => setScene("walk"), goodbyeMs),
        window.setTimeout(() => setScene("credits"), goodbyeMs + walkMs),
      );
    }

    let cancelled = false;
    let stopMusic: (() => void) | null = null;
    cleanup.current = () => {
      cancelled = true;
      timers.forEach(timer => window.clearTimeout(timer));
      stopMusic?.();
    };

    if (new URLSearchParams(window.location.search).get("sound") === "off") return;
    // 預覽按鈕可解鎖；正式投影沿用開場點過畫面時已開啟的音訊。
    const playMusic = () => {
      if (cancelled) return;
      stopMusic = playSoundTrack((audio, output) => {
        renderTheme(audio, output, "farewell");
      }, AUDIO.farewellMusic);
      if (!stopMusic && fromGesture) setAudioUnavailable(true);
    };
    if (fromGesture) {
      void unlockSound().then(playMusic, () => {
        if (!cancelled) setAudioUnavailable(true);
      });
    } else {
      queueMicrotask(playMusic);
    }
  }, [finish, reduced, stop]);

  return { scene, playing, start, finish, audioUnavailable };
}

export function ProjectedFarewell() {
  const { scene, start } = useFarewellPlayback();
  useEffect(() => start(), [start]);
  return <div className="farewell-projection"><FarewellScene scene={scene} /></div>;
}

export function FarewellScene({ scene }: { scene: Scene }) {
  return <section className="farewell-stage" data-scene={scene} aria-label="老胡的退休片尾"
      style={{"--walk-duration": `${walkMs}ms`} as CSSProperties}>
      <FarewellScenery />
      {(scene === "ready" || scene === "goodbye") && <header className="farewell-title">
        {CREDIT_FAREWELL.title && <h1>{CREDIT_FAREWELL.title}</h1>}
        {scene === "goodbye" && CREDIT_FAREWELL.line && <p>「{CREDIT_FAREWELL.line}」</p>}
      </header>}
      {scene !== "credits" && <div className="farewell-cast" aria-label="老胡領著六位夥伴走向夜色">
        {names.map((who, index) => <div key={who} className="farewell-character"
          style={{"--character-index": index} as CSSProperties}>
          <PixelSprite sprite={portraits[who].explore} label={who} />
        </div>)}
      </div>}
      {scene === "credits" && <div className="farewell-card" role="status">
        {CREDIT_FAREWELL.heading && <h2>{CREDIT_FAREWELL.heading}</h2>}
        {CREDIT_FAREWELL.message && <p>{CREDIT_FAREWELL.message}</p>}
      </div>}
  </section>;
}
