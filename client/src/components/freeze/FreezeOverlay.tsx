import { useEffect, useState } from "react";
import { ICE_CARDS, type IceCard } from "../../geologist/iceCards.ts";
import { PixelSprite, spriteDataUrl, toSprite, type SpriteData } from "../PixelSprite.tsx";
import S from "../../content/screen.json";
import "./freeze.css";

/**
 * 冰封暫停：主持人按「冰封」時，蓋在投影或手機的任何畫面上面。
 *
 * - 投影（surface="screen"）：冰霜從四邊慢慢長進來，中間大字「冰期來臨・遊戲暫停」，
 *   下方每 8 秒換一張冰河地形卡。
 * - 手機（surface="phone"）：結霜畫面＋「暫停中」，中間隨機一張卡，點卡片換一張。
 *
 * 整個元件 position: fixed、疊在最上層，會擋住底下所有點擊。
 * 底下畫面的動畫要一起停住時，在外層容器加 data-frozen 屬性（規則在 freeze.css）。
 * 動畫開關沿用 <html data-motion>：投影預設播放、?motion=reduce 停用；手機跟著系統設定。
 */
export function FreezeOverlay({ surface }: { surface: "screen" | "phone" }) {
  return (
    <div
      className={`freeze freeze-${surface}`}
      role="dialog"
      aria-modal="true"
      aria-label={S.freeze.label}
      style={{ "--frost-fringe": FRINGE } as React.CSSProperties}
    >
      <div className="freeze-veil" aria-hidden="true" />
      <div className="freeze-frost" aria-hidden="true">
        <i className="freeze-edge freeze-edge-top" />
        <i className="freeze-edge freeze-edge-right" />
        <i className="freeze-edge freeze-edge-bottom" />
        <i className="freeze-edge freeze-edge-left" />
      </div>
      {surface === "screen" ? <ScreenContent /> : <PhoneContent />}
    </div>
  );
}

/** 冰霜往內長的鋸齒邊（16×6 格，橫向重複；c 淡藍冰、q 冰白） */
const FRINGE = spriteDataUrl([
  "cqccccqcccccqccc",
  "ccccqcc.cccccc.c",
  "cqcc.cc..cqcc..c",
  ".cc...c...cc...q",
  ".c....q....c....",
  ".q.........q....",
]);

/** 投影：每 8 秒換下一張 */
const CARD_SECONDS = 8;

function ScreenContent() {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setIndex((i) => (i + 1) % ICE_CARDS.length), CARD_SECONDS * 1000);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <div className="freeze-body">
      <h1 className="freeze-title" role="status">
        <span>{S.freeze.banner1}</span>
        <span className="freeze-dot">・</span>
        <span>{S.freeze.banner2}</span>
      </h1>
      <IceCardView key={index} card={ICE_CARDS[index]} />
      <div className="freeze-progress" aria-hidden="true">
        {ICE_CARDS.map((card, i) => (
          <i key={card.id} className={i === index ? "on" : undefined} />
        ))}
        {/* key 讓進度條每換一張卡就從頭跑 */}
        <b key={index} style={{ animationDuration: `${CARD_SECONDS}s` }} />
      </div>
    </div>
  );
}

/** 手機：隨機一張，點卡片換成另一張 */
function PhoneContent() {
  const [index, setIndex] = useState(() => Math.floor(Math.random() * ICE_CARDS.length));
  const next = () =>
    setIndex((i) => (i + 1 + Math.floor(Math.random() * (ICE_CARDS.length - 1))) % ICE_CARDS.length);
  return (
    <div className="freeze-body">
      <h1 className="freeze-title" role="status">{S.freeze.phoneTitle}</h1>
      <p className="freeze-sub">{S.freeze.phoneSub}</p>
      <button type="button" className="freeze-card-button" onClick={next} aria-label={S.freeze.nextCard}>
        <IceCardView key={index} card={ICE_CARDS[index]} />
      </button>
      <p className="freeze-hint">{S.freeze.hint}</p>
    </div>
  );
}

function IceCardView({ card }: { card: IceCard }) {
  return (
    <article className="freeze-card">
      <PixelSprite sprite={ICONS[card.id] ?? ICONS.lgm} className="freeze-card-icon" />
      <div className="freeze-card-text">
        <h2>{card.term}</h2>
        <p>{card.line}</p>
      </div>
    </article>
  );
}

/*
 * 每張卡的像素圖示（12×12，一個字元一格，顏色字元見 PixelSprite.tsx 的 PIXEL_COLORS）：
 * q 冰白、c 淡藍冰、b／B 藍（湖水、地球）、n／N／u 岩石、t／T 砂礫、e 草地、y 太陽、g 軌道、. 透明。
 * 新增卡片時在這裡加一個同 id 的圖示；沒有圖示的卡片會用雪花。
 */
const ICONS: Record<string, SpriteData> = {
  // 冰磧石：大小不一的石塊和砂混成一堆
  till: toSprite([
    "............",
    "............",
    "............",
    ".....nn.....",
    "....nuNn....",
    "..tt.nN.uu..",
    ".tTTt..unNn.",
    ".tTt.nn.nNn.",
    "..t.nuNn....",
    ".uu.nNNn.tt.",
    "unNntttttTTt",
    "TTTTTTTTTTTT",
  ]),
  // 末次冰期：雪花
  lgm: toSprite([
    "............",
    ".....c......",
    "...q.c.q....",
    "....ccc.....",
    ".q...c...q..",
    "..c..c..c...",
    "cccccqccccc.",
    "..c..c..c...",
    ".q...c...q..",
    "....ccc.....",
    "...q.c.q....",
    ".....c......",
  ]),
  // 馬蘭科維奇循環：橢圓軌道，太陽在焦點上
  milankovitch: toSprite([
    "............",
    "...gggggg...",
    "..g......g..",
    ".g........g.",
    "g...yy.....g",
    "g..yyyy....g",
    "g..yyyy...bb",
    "g...yy....bB",
    ".g........g.",
    "..g......g..",
    "...gggggg...",
    "............",
  ]),
  // 冰斗：山頂挖出的碗，底下積水
  cirque: toSprite([
    "............",
    "............",
    "..q......q..",
    ".qnq....qnn.",
    ".nNn....nNn.",
    ".nN......Nn.",
    "nnN......NNn",
    "nN........Nn",
    "nN........Nn",
    "nNqcbbbbcqNn",
    "nNNnnnnnnNNn",
    "NNNNNNNNNNNN",
  ]),
  // 羊背石：冰從左邊流過來，左坡緩而光滑，右邊陡而破碎
  "roche-moutonnee": toSprite([
    ".........q..",
    "..cccccccq..",
    ".........q..",
    "............",
    "............",
    ".......u....",
    ".....uuuN...",
    "...uuunnNN..",
    ".uuunnnnNnN.",
    "uunnnnnnnNNN",
    "nnnnnnnnnNNn",
    "TTTTTTTTTTTT",
  ]),
  // 蛇丘：從上面看，一條蜿蜒的砂礫長堤
  esker: toSprite([
    "eeeeeeeeeeee",
    "eeeeeeettTee",
    "eeeeeettTeee",
    "eeeettTTeeee",
    "eettTTeeeeee",
    "ettTeeeeeeee",
    "ettTTeeeeeee",
    "eetttTTeeeee",
    "eeeettTTTeee",
    "eeeeeeettTee",
    "eeeeeeettTee",
    "eeeeeettTeee",
  ]),
  // 冰河擦痕：岩床上一道道平行的刮痕
  striation: toSprite([
    "............",
    "............",
    "...uuuuuuu..",
    "..unnnnnnnN.",
    ".unqqqnnnnnN",
    "unnnnnqqqnnN",
    "unqqnnnnnnNN",
    "unnnnqqqqnNN",
    "unnqqnnnnnNN",
    "NnnnnnnqqqNN",
    "NNNNNNNNNNNN",
    "............",
  ]),
  // U 形谷：谷壁陡直、谷底寬平
  "u-valley": toSprite([
    "............",
    "............",
    "qq........qq",
    "nn........nn",
    "nnn......nnn",
    "nnN......Nnn",
    "nnN......Nnn",
    "nnNN....NNnn",
    "nnnNbbbbNnnn",
    "nnnnNNNNnnnn",
    "NNNNNNNNNNNN",
    "NNNNNNNNNNNN",
  ]),
  // 角峰：尖尖的金字塔形山峰，頂上積雪
  horn: toSprite([
    ".....q......",
    ".....qq.....",
    "....qqN.....",
    "....qnNN....",
    "...qnnNN....",
    "...nnnNNN...",
    "..qnnnNNN...",
    "..nnnnNNNN..",
    ".nnnnnNNNN..",
    ".nnnnnNNNNN.",
    "nnnnnnNNNNNN",
    "NNNNNNNNNNNN",
  ]),
  // 漂礫：平地上一顆突兀的大石頭
  erratic: toSprite([
    "............",
    "............",
    "............",
    "....uuuu....",
    "..uunnnnN...",
    ".unnnnnnNN..",
    ".unnnnnnnNN.",
    "unnnnnnnnNN.",
    "unnnnnnnnNNN",
    ".NnnnnnnNNN.",
    "eeeNNNNNNeee",
    "eeeeeeeeeeee",
  ]),
};
