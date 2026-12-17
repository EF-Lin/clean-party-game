import { useEffect, useState } from "react";
import { AUDIO } from "../../../shared/config.ts";
import { FreezeOverlay } from "../components/freeze/FreezeOverlay.tsx";
import { playSoundTrack, unlockSound } from "../screen/sound.ts";
import { renderWind } from "../screen/windSound.ts";
import { Geologist } from "../components/Geologist.tsx";

/**
 * /styleguide?preview=freeze：冰封暫停的預覽（假資料，不連伺服器）。
 * - 投影：整個視窗當投影，1280×720 為基準
 * - 手機：中間一個 375×740 的手機框
 * 底下放一個會動的假畫面（倒數條、老胡），冰封時加上 data-frozen，可以確認底下的動畫有停住。
 */
export function FreezePreview() {
  const [surface, setSurface] = useState<"screen" | "phone">("screen");
  const [frozen, setFrozen] = useState(true);
  const [wind, setWind] = useState(false);

  useEffect(() => {
    if (!wind) return;
    let stop: (() => void) | null = null;
    let cancelled = false;
    void unlockSound().then(() => {
      if (!cancelled) stop = playSoundTrack(renderWind, AUDIO.wind);
    });
    return () => {
      cancelled = true;
      stop?.();
    };
  }, [wind]);

  const stage = (
    <div className="freeze-demo" data-frozen={frozen ? "" : undefined}>
      <p className="freeze-demo-label">第 3 題・{surface === "screen" ? "投影" : "手機"}的假畫面</p>
      <div className="freeze-demo-bar"><span /></div>
      <Geologist action="hammer" />
      {frozen && <FreezeOverlay surface={surface} />}
    </div>
  );

  return (
    <div className="freeze-preview">
      <nav className="freeze-preview-controls">
        <a href="/styleguide">‹ 樣式預覽</a>
        <button type="button" onClick={() => setSurface("screen")}>{surface === "screen" ? "▶ " : ""}投影</button>
        <button type="button" onClick={() => setSurface("phone")}>{surface === "phone" ? "▶ " : ""}手機</button>
        <button type="button" onClick={() => setFrozen((f) => !f)}>{frozen ? "解凍" : "冰封"}</button>
        <button type="button" onClick={() => setWind((w) => !w)}>{wind ? "停止風聲" : "播放風聲"}</button>
      </nav>
      {surface === "screen" ? (
        <div className="page screen freeze-demo-screen" key="screen">{stage}</div>
      ) : (
        <div className="freeze-demo-phone" key="phone">{stage}</div>
      )}
    </div>
  );
}
