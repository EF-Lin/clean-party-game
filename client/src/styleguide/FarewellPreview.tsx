import { FarewellScene, useFarewellPlayback } from "../screen/Farewell.tsx";

export function FarewellPreview() {
  const { scene, playing, start, finish, audioUnavailable } = useFarewellPlayback();

  return <main className="farewell-preview">
    <nav><a href="/styleguide">‹ 樣式預覽</a>　<a href="/styleguide?preview=grand-finale">‹ 新版總結算</a>　<a href="/styleguide?preview=screen&phase=final&credits=star">專案 QR code ›</a></nav>
    <FarewellScene scene={scene} />
    <div className="farewell-controls">
      <button type="button" onClick={() => start(true)} disabled={playing}>{scene === "ready" ? "播放片尾" : "重播片尾"}</button>
      {playing && <button type="button" onClick={finish}>{scene === "credits" ? "結束播放" : "跳到謝幕"}</button>}
    </div>
    {audioUnavailable && <p className="farewell-notice" role="status">瀏覽器無法播放配樂。</p>}
  </main>;
}
