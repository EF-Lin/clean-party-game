import { useEffect, useRef, useState } from "react";
import { GROUPS } from "../../../shared/config.ts";
import type { GroupProgress } from "../../../shared/types.ts";
import { MorningCamp } from "../screen/MorningCamp.tsx";
import { arrangements, renderTheme } from "./themeMusic.ts";

const INITIAL: readonly GroupProgress[] = [
  { group: "y1", joined: 11, total: 14, answered: 0 },
  { group: "y2", joined: 15, total: 15, answered: 0 },
  { group: "y3", joined: 8, total: 13, answered: 0 },
  { group: "y4", joined: 10, total: 12, answered: 0 },
  { group: "y5", joined: 5, total: 10, answered: 0 },
];

/** 開場大廳（清晨探勘營地）的獨立預覽：/styleguide?preview=morning-camp */
export function MorningCampPreview() {
  const [groups, setGroups] = useState<GroupProgress[]>(() => INITIAL.map((g) => ({ ...g })));
  const [cursor, setCursor] = useState(0);
  const [lineOffset, setLineOffset] = useState(0);
  const music = useExploreMusic();
  const url = "https://example.invalid/";

  function addPlayer() {
    setGroups((prev) => {
      // 找下一個還沒滿人的組；都滿了就從頭再 +1（模擬現場新增玩家）
      for (let i = 0; i < prev.length; i++) {
        const idx = (cursor + i) % prev.length;
        if (prev[idx].joined < prev[idx].total) {
          setCursor((idx + 1) % prev.length);
          return prev.map((g, k) => (k === idx ? { ...g, joined: g.joined + 1 } : g));
        }
      }
      const idx = cursor % GROUPS.length;
      setCursor((idx + 1) % GROUPS.length);
      return prev.map((g, k) => (k === idx ? { ...g, joined: g.joined + 1, total: g.total + 1 } : g));
    });
  }

  return (
    <main className="sg-shell sg-shell-dark" aria-label="清晨探勘營地預覽">
      <div className="sg-shell-stage">
        <div className="page screen" data-stage="explore">
          <MorningCamp groups={groups} url={url} lineOffset={lineOffset} />
        </div>
      </div>
      <nav className="sg-dock" aria-label="預覽控制">
        <a href="/styleguide">‹ 樣式預覽</a>
        <span className="sg-dock-sep" aria-hidden="true" />
        <button type="button" onClick={addPlayer}>模擬玩家加入</button>
        <button type="button" onClick={() => setGroups(INITIAL.map((g) => ({ ...g, joined: g.total })))}>
          全部到齊
        </button>
        <button type="button" onClick={() => setGroups(INITIAL.map((g) => ({ ...g })))}>
          重設人數
        </button>
        <button type="button" onClick={() => setLineOffset((n) => n + 1)}>
          切換台詞
        </button>
        <button type="button" aria-pressed={music.on} onClick={music.toggle}>
          {music.on ? "停止配樂" : "播放探勘配樂"}
        </button>
      </nav>
    </main>
  );
}

/** 預覽用：循環播放地質探勘的配樂（正式畫面由 stageMusic.ts 負責） */
function useExploreMusic() {
  const [on, setOn] = useState(false);
  const ctx = useRef<AudioContext | null>(null);
  useEffect(() => {
    if (!on) return;
    let stopped = false;
    let source: AudioBufferSourceNode | undefined;
    (async () => {
      const rate = 44100;
      const frames = Math.round((32 * 60) / arrangements.explore.bpm * rate);
      const offline = new OfflineAudioContext(1, frames, rate);
      renderTheme(offline, offline.destination, "explore", 0);
      const buffer = await offline.startRendering();
      if (stopped) return;
      const audio = (ctx.current ??= new AudioContext());
      await audio.resume();
      source = audio.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const gain = audio.createGain();
      gain.gain.value = 0.5;
      source.connect(gain).connect(audio.destination);
      source.start();
    })().catch(() => {});
    return () => { stopped = true; source?.stop(); };
  }, [on]);
  useEffect(() => () => { void ctx.current?.close().catch(() => {}); }, []);
  return { on, toggle: () => setOn((v) => !v) };
}
