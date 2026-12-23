import { useEffect, useRef, useState } from "react";
import { GROUPS, type GroupId } from "../../../shared/config.ts";
import { FinaleHandheld } from "../player/FinaleHandheld.tsx";
import { GrandFinaleBoard, type FinaleRow } from "../screen/GrandFinale.tsx";
import { arrangements, renderTheme } from "./themeMusic.ts";

// 假資料：伺服器算好的各組兩關分數、加減分與名次（依名次排好）
export const finaleSamples: Record<string, { label: string; rows: FinaleRow[] }> = {
  normal: {
    label: "一般",
    rows: [
      { group: "y3", explore: 14200, quiz: 12000, adjust: 0, total: 26200, rank: 1 },
      { group: "y1", explore: 16800, quiz: 8000, adjust: 0, total: 24800, rank: 2 },
      { group: "y4", explore: 9800, quiz: 13000, adjust: 0, total: 22800, rank: 3 },
      { group: "y2", explore: 12500, quiz: 6000, adjust: 0, total: 18500, rank: 4 },
      { group: "y5", explore: 7600, quiz: 9000, adjust: 0, total: 16600, rank: 5 },
    ],
  },
  adjust: {
    label: "有加減分",
    rows: [
      { group: "y1", explore: 16800, quiz: 8000, adjust: 2000, total: 26800, rank: 1 },
      { group: "y3", explore: 14200, quiz: 12000, adjust: -500, total: 25700, rank: 2 },
      { group: "y4", explore: 9800, quiz: 13000, adjust: 1000, total: 23800, rank: 3 },
      { group: "y2", explore: 12500, quiz: 6000, adjust: 0, total: 18500, rank: 4 },
      { group: "y5", explore: 7600, quiz: 9000, adjust: -1000, total: 15600, rank: 5 },
    ],
  },
  tie: {
    label: "並列冠軍",
    rows: [
      { group: "y3", explore: 14200, quiz: 12000, adjust: 0, total: 26200, rank: 1 },
      { group: "y4", explore: 13200, quiz: 13000, adjust: 0, total: 26200, rank: 1 },
      { group: "y1", explore: 16800, quiz: 8000, adjust: 0, total: 24800, rank: 3 },
      { group: "y2", explore: 12500, quiz: 6000, adjust: 0, total: 18500, rank: 4 },
      { group: "y5", explore: 12500, quiz: 6000, adjust: 0, total: 18500, rank: 4 },
    ],
  },
};
const samples = finaleSamples;

/** 主持人按一次「下一步」揭曉一個名次；並列的同時揭曉（與伺服器的 advance 相同） */
function nextRevealed(rows: readonly FinaleRow[], revealed: number) {
  if (revealed >= rows.length) return revealed;
  const rank = rows[rows.length - 1 - revealed].rank;
  return revealed + rows.filter((row) => row.rank === rank).length;
}

export function GrandFinalePreview() {
  const [sample, setSample] = useState("normal");
  const [revealed, setRevealed] = useState(0);
  const [mine, setMine] = useState<GroupId>("y1");
  const rows = samples[sample].rows;
  const music = useLoopMusic();

  return (
    <main className="gf-preview">
      <nav>
        <a href="/styleguide">‹ 樣式預覽</a>　<a href="/styleguide?preview=arcade-standings">復古街機排行榜</a>
      </nav>
      <div className="gf-preview-screen">
        <GrandFinaleBoard key={sample} rows={rows} revealed={revealed} />
      </div>
      <div className="gf-preview-controls">
        <label>
          示範資料{" "}
          <select value={sample} onChange={(e) => { setSample(e.target.value); setRevealed(0); }}>
            {Object.entries(samples).map(([id, s]) => <option key={id} value={id}>{s.label}</option>)}
          </select>
        </label>
        <button type="button" disabled={revealed >= rows.length} onClick={() => setRevealed((r) => nextRevealed(rows, r))}>
          下一步（揭曉名次）
        </button>
        <button type="button" onClick={() => setRevealed(0)}>從頭</button>
        <button type="button" onClick={() => setRevealed(rows.length)}>全部揭曉</button>
        <button type="button" aria-pressed={music.on} onClick={music.toggle}>{music.on ? "停止配樂" : "播放聖誕配樂"}</button>
        <label>
          手機組別{" "}
          <select value={mine} onChange={(e) => setMine(e.target.value as GroupId)}>
            {GROUPS.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
        </label>
      </div>
      <div className="gf-preview-phone">
        <FinaleHandheld as="section" rows={rows} revealed={revealed} group={mine} sound={false} />
      </div>
    </main>
  );
}

/** 預覽用：循環播放知識王的聖誕配樂（正式畫面由 stageMusic.ts 負責） */
function useLoopMusic() {
  const [on, setOn] = useState(false);
  const ctx = useRef<AudioContext | null>(null);
  useEffect(() => {
    if (!on) return;
    let stopped = false;
    let source: AudioBufferSourceNode | undefined;
    (async () => {
      const rate = 44100;
      const frames = Math.round((32 * 60) / arrangements.study.bpm * rate);
      const offline = new OfflineAudioContext(1, frames, rate);
      renderTheme(offline, offline.destination, "study", 0);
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
