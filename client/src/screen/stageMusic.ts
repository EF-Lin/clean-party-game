import { useEffect } from "react";
import { AUDIO } from "../../../shared/config.ts";
import type { ScreenView } from "../../../shared/types.ts";
import { arrangements, renderTheme } from "../styleguide/themeMusic.ts";
import { playSoundTrack, useNeedsSoundUnlock } from "./sound.ts";
import { renderWind } from "./windSound.ts";

function backgroundTrack(view: ScreenView | null) {
  // 冰封時配樂停下，改播風聲（見 useStageMusic）
  if (view?.frozen) return null;
  // 酒精知識王從大廳到最後一題的排行榜都播同一首，切畫面時不會中斷
  if (view?.stage === "quiz" && view.phase !== "break" && view.phase !== "final") return "study";
  // 整場總結算的名次表沿用聖誕配樂（從知識王最後一題接過來不中斷；進片尾後切回地質風）
  if (view?.phase === "final" && view.finalKind === "overall" && view.finalScene === "standings") return "study";
  // 地質探勘從開場大廳一路播到最後一題的排行榜（中場、探勘結算不放）
  if (view?.stage === "explore" && view.phase !== "break" && view.phase !== "final") {
    return "explore";
  }
  // 片尾的製作名單沿用地質探勘的配樂（退休動畫有自己的配樂）
  if (view?.phase === "final" && view.finalScene === "roll") return "explore";
  return null;
}

/** 背景配樂與主持人事件音效共用投影的音訊開關。 */
export function useStageMusic(view: ScreenView | null) {
  const track = backgroundTrack(view);
  const needsUnlock = useNeedsSoundUnlock();
  const frozen = !!view?.frozen;

  // 冰封：循環的風聲
  useEffect(() => {
    if (!frozen || needsUnlock || new URLSearchParams(location.search).get("sound") === "off") return;
    const stop = playSoundTrack(renderWind, AUDIO.wind);
    return () => stop?.();
  }, [frozen, needsUnlock]);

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
      }, AUDIO.stageMusic);
    }

    void prepareAndPlay(track).catch(() => {});
    return () => {
      active = false;
      if (stopTrack) source?.stop();
      stopTrack?.();
    };
  }, [track, needsUnlock]);
}
