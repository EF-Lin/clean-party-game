/**
 * 把螢幕像素密度（devicePixelRatio）寫進 <html> 的 --dpr 變數，
 * tokens.css 用它把字級對到俐方體的 12px 格線，字才會銳利。
 *
 * 例如 Windows 縮放 125% 時 --dpr 是 1.25；iPhone 是 3。
 * 使用者改縮放、或把視窗拖到另一個螢幕時，會自動更新。
 */
export function initPixelSnap() {
  const root = document.documentElement;
  const update = () => {
    const dpr = window.devicePixelRatio || 1;
    // 有些裝置回報 2.0000000596 這種有誤差的值，無條件進位時會多跳一級，所以先取到小數 3 位
    root.style.setProperty("--dpr", String(Math.round(dpr * 1000) / 1000));
    // 密度一改變就再更新一次（每次只監聽「目前這個密度」）
    window.matchMedia(`(resolution: ${dpr}dppx)`).addEventListener("change", update, { once: true });
  };
  update();
}
