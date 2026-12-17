import QRCode from "qrcode";
import { useMemo } from "react";
import { CREDIT_STAR } from "../geologist/credits.ts";
import "../components/fieldNotebook.css";
import "./starNote.css";

/**
 * 片尾最後一段：野外筆記本的一頁，用鉛筆畫上專案 repo 的 QR code，請大家給個 Star。
 * 文字與網址在 credits.local.json 的 star 段設定（見 ../geologist/credits.ts）；url 留空就不畫 QR code。
 * linkText：手機版用，網址底下多一個可以直接點開的連結（自己的手機掃不到自己螢幕上的 QR code）。
 */
export function StarNote({ linkText }: { linkText?: string } = {}) {
  const { title, url, note } = CREDIT_STAR;
  return (
    <section className="field-notebook star-note" aria-label={title || "專案 QR code"}>
      <header>
        <span className="field-notebook-label">FIELD NOTES</span>
        {title && <h2>{title}</h2>}
        {note && <p>{note}</p>}
      </header>
      <div className="star-note-body">
        {url && <PencilQr url={url} />}
        {url && <p className="star-note-url">{url.replace(/^https?:\/\//, "")}</p>}
        {url && linkText && (
          <a className="button-link star-note-link" href={url} target="_blank" rel="noopener noreferrer">
            {linkText}
          </a>
        )}
        <span className="star-note-star" aria-hidden="true">★</span>
      </div>
    </section>
  );
}

/** 中間挖空放星星的大小（模組數）；用最高容錯等級，挖掉這一塊仍然掃得到 */
const HOLE = 11;


/**
 * 直接畫在筆記紙上的 QR code（不貼白底）：資料點是圓點，三個定位角是圓角方框，
 * 中間挖空畫一顆紅筆星星。顏色用筆記本的鉛筆色。
 */
function PencilQr({ url }: { url: string }) {
  const qr = useMemo(() => {
    try {
      return QRCode.create(url, { errorCorrectionLevel: "H" });
    } catch {
      return null;
    }
  }, [url]);
  if (!qr) return null;
  const n = qr.modules.size;
  const holeStart = Math.floor((n - HOLE) / 2);
  const inFinder = (r: number, c: number) => (r < 7 || r >= n - 7) && (c < 7 || c >= n - 7) && !(r >= n - 7 && c >= n - 7);
  const inHole = (r: number, c: number) =>
    r >= holeStart && r < holeStart + HOLE && c >= holeStart && c < holeStart + HOLE;

  const dots: React.ReactNode[] = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!qr.modules.get(r, c) || inFinder(r, c) || inHole(r, c)) continue;
      dots.push(<circle key={`${r}-${c}`} cx={c + 0.5} cy={r + 0.5} r={0.46} />);
    }
  }
  const finders = [
    [0, 0],
    [0, n - 7],
    [n - 7, 0],
  ].map(([r, c]) => (
    <g key={`f${r}-${c}`}>
      <rect x={c + 0.5} y={r + 0.5} width={6} height={6} rx={1.6} className="star-qr-ring" />
      <rect x={c + 2} y={r + 2} width={3} height={3} rx={0.9} />
    </g>
  ));
  const center = holeStart + HOLE / 2;

  return (
    <svg className="star-note-qr" viewBox={`-2 -2 ${n + 4} ${n + 4}`} role="img" aria-label={`QR code：${url}`}>
      <g className="star-qr-ink">
        {dots}
        {finders}
      </g>
      {/* 和右上角那顆一樣，用字型裡的 ★；字型的 ★ 偏上，往下移一點才會置中 */}
      <text className="star-qr-star" x={center} y={center + 1.2} fontSize={HOLE - 1} textAnchor="middle" dominantBaseline="central">
        ★
      </text>
    </svg>
  );
}
