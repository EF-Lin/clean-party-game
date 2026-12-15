import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { PixelSprite } from "../components/PixelSprite.tsx";
import { navyProfessor, portraits } from "../components/characterArt.ts";
import { arrangements, renderTheme, type Arrangement } from "./themeMusic.ts";
import "./musicPreview.css";

const choices = ["study", "explore", "farewell"] as const;

export function MusicPreview() {
  const [choice, setChoice] = useState<Arrangement>("study");
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [volume, setVolume] = useState(65);
  const [navy, setNavy] = useState(true);
  const [error, setError] = useState("");
  const context = useRef<AudioContext | null>(null);
  const output = useRef<GainNode | null>(null);
  const session = useRef(0);
  const frame = useRef(0);
  const track = arrangements[choice];
  const professor = navy ? navyProfessor : portraits.老胡;

  function mute() {
    session.current++;
    window.cancelAnimationFrame(frame.current);
    output.current?.disconnect();
    output.current = null;
  }

  useEffect(() => () => {
    mute();
    if (context.current) void context.current.close().catch(() => {});
    context.current = null;
  }, []);

  async function play(arrangement: Arrangement, loudness: number) {
    mute();
    const id = session.current;
    setPosition(0);
    setError("");
    setPlaying(true);
    try {
      const audio = (context.current ??= new AudioContext());
      await audio.resume();
      if (id !== session.current) return;
      const gain = audio.createGain();
      gain.gain.value = loudness / 100;
      gain.connect(audio.destination);
      output.current = gain;
      const {startAt, duration} = renderTheme(audio, gain, arrangement);
      function update() {
        const progress = Math.min(1, Math.max(0, (audio.currentTime-startAt) / duration));
        setPosition(progress);
        if (progress < 1) frame.current = window.requestAnimationFrame(update);
        else {
          mute();
          setPlaying(false);
        }
      }
      frame.current = window.requestAnimationFrame(update);
    } catch {
      if (id !== session.current) return;
      mute();
      setPlaying(false);
      setError("瀏覽器無法播放音樂。可再按一次播放。");
    }
  }

  function choose(next: Arrangement) {
    if (next === choice) return;
    setChoice(next);
    setPosition(0);
    if (playing) void play(next, volume);
  }

  return <main className="music-preview" data-track={choice}>
    <nav><a href="/styleguide">‹ 樣式預覽</a>　<a href="/styleguide?preview=feedback">音效與震動 ›</a></nav>
    <section className="music-console" aria-labelledby="music-title">
      <header>
        <PixelSprite sprite={professor[choice === "study" ? "christmas" : "explore"]} label="老胡" />
        <div>
          <h1 id="music-title">老胡的主題旋律</h1><p>{track.detail}</p>
          <button type="button" className="music-outfit" aria-pressed={navy} onClick={() => setNavy(value => !value)}>深藍外套試樣</button>
        </div>
      </header>
      <div className="music-choices" aria-label="編曲">
        {choices.map(key => <button type="button" key={key} aria-pressed={key === choice} onClick={() => choose(key)}>{arrangements[key].title}</button>)}
      </div>
      <div className="music-display">
        <strong>{track.title}</strong><span>{track.bpm} BPM</span>
        <progress aria-label="播放進度" value={position} max={1} />
      </div>
      <div className="music-controls">
        <button type="button" onClick={() => {
          if (playing) { mute(); setPlaying(false); setPosition(0); }
          else void play(choice, volume);
        }}>{playing ? "停止" : position === 1 ? "重播" : "播放"}</button>
        <label>音量 <input aria-label="音量" type="range" min={0} max={100} value={volume}
          style={{"--volume-fill": `${volume}%`} as CSSProperties} onChange={event => {
          const next = Number(event.target.value);
          setVolume(next);
          if (output.current && context.current) output.current.gain.setTargetAtTime(next/100, context.current.currentTime, .02);
        }} /> <span aria-hidden="true">{volume}%</span></label>
      </div>
      {error && <p role="status">{error}</p>}
    </section>
  </main>;
}
