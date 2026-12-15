import { FarewellScene, useFarewellPlayback } from "../screen/Farewell.tsx";

export function FarewellPreview() {
  const { scene, playing, start, finish, audioUnavailable } = useFarewellPlayback();

  return <main className="farewell-preview">
    <nav><a href="/styleguide?preview=feedback">‹ 音效與震動</a></nav>
    <FarewellScene scene={scene} />
    <div className="farewell-controls">
      <button type="button" onClick={() => start(true)} disabled={playing}>{scene === "ready" ? "播放片尾" : "重播片尾"}</button>
      {playing && <button type="button" onClick={finish}>{scene === "credits" ? "結束播放" : "跳到謝幕"}</button>}
    </div>
    {audioUnavailable && <p className="farewell-notice" role="status">瀏覽器無法播放配樂。</p>}
  </main>;
}
