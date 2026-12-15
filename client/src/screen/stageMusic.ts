import { useEffect } from "react";
import type { ScreenView } from "../../../shared/types.ts";
import { arrangements, renderTheme } from "../styleguide/themeMusic.ts";
import { playSoundTrack, useNeedsSoundUnlock } from "./sound.ts";

function backgroundTrack(view: ScreenView | null) {
  // 酒精知識王從大廳到最後一題的排行榜都播同一首，切畫面時不會中斷
  if (view?.stage === "quiz" && view.phase !== "break" && view.phase !== "final") return "study";
  if (view?.stage === "explore" && view.phase !== "lobby" && view.phase !== "break" && view.phase !== "final") {
    return "explore";
  }
  return null;
}

/** 背景配樂與主持人事件音效共用投影的音訊開關。 */
export function useStageMusic(view: ScreenView | null) {
  const track = backgroundTrack(view);
  const needsUnlock = useNeedsSoundUnlock();

  useEffect(() => {
    if (!track || needsUnlock || new URLSearchParams(location.search).get("sound") === "off") return;

    let active = true;
    let source: AudioBufferSourceNode | undefined;
    let stopTrack: (() => void) | null = null;

    async function prepareAndPlay(arrangement: NonNullable<typeof track>) {
      // 交由音訊引擎循環八小節，切題或畫面掉格時節拍也能接續。
      const sampleRate = 44100;
      const loopFrames = Math.round(32 * 60 / arrangements[arrangement].bpm * sampleRate);
      const offline = new OfflineAudioContext(1, loopFrames, sampleRate);
      renderTheme(offline, offline.destination, arrangement, 0);
      const buffer = await offline.startRendering();
      if (!active) return;

      stopTrack = playSoundTrack((audio, output) => {
        source = audio.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.connect(output);
        source.start();
      }, .25);
    }

    void prepareAndPlay(track).catch(() => {});
    return () => {
      active = false;
      if (stopTrack) source?.stop();
      stopTrack?.();
    };
  }, [track, needsUnlock]);
}
