import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import type { ScreenView } from "../../../shared/types.ts";
import { FieldNotebook } from "../components/FieldNotebook.tsx";
import { groupMascots } from "../components/FieldMascot.tsx";
import { PixelSprite } from "../components/PixelSprite.tsx";
import { portraits } from "../components/characterArt.ts";
import { FIRE, TENT } from "../geologist/GeoLayer.tsx";
import { motionMode } from "../theme/motion.ts";
import { Geologist } from "../components/Geologist.tsx";
import S from "../content/screen.json";
import { fill, Rich } from "../content/text.tsx";
import "./breakCamp.css";

/* ───── 山：用很小的畫布一格一格畫，再放大成像素風（同片尾場景的做法） ─────
 * 畫布高 252 格，寬度跟著整個螢幕的比例：投影比 16:9 寬時，山會一路延伸到左右兩邊，不會留黑邊。
 * 座標以 16:9 舞台（寬 448 格）為準；遠山只有中間一組，近山和松林一路延伸到兩側。
 *
 * 遠山照素描山的畫法：
 * - 山形不對稱：左坡長而緩、右坡短而陡，峰頂微微勾向右邊
 * - 從峰頂往左下有一條轉折的主稜線，把山分成「朝月光的左面」和「陰影裡的右面」；
 *   左面下半段再被一條支稜切出一塊比較暗的山腰
 * - 用像素排出的橫線（左面）和交叉的點（右面）當素描的排線陰影
 * - 主峰右後方疊一座比較矮的山，左前方山腳再擺一座小山，層次才出來 */
const RIDGE_W = 448;
const RIDGE_H = 252;
/** 山腳的高度：比近山低，山腳藏在近山和松林後面，兩側才不會露出平平的底邊 */
const BASE_Y = 192;
type Point = readonly [x: number, y: number];
/** 一座山：峰頂 (px, py)，左右山腳的 x */
interface Mountain { px: number; py: number; lx: number; rx: number }
/** 只有一組山：主峰、右後方比較矮的一座、主峰左前方山腳的一座小山（後面的先畫） */
const MOUNTAINS: Mountain[] = [
  { px: 282, py: 88, lx: 214, rx: 430 },
  { px: 222, py: 56, lx: 10, rx: 318 },
  { px: 160, py: 118, lx: 86, rx: 236 },
];
/** 近山：低矮的山稜，上面長一排松樹 */
const NEAR_RIDGE: Point[] = [
  [0, 172], [30, 160], [62, 170], [96, 158], [130, 168], [160, 176], [196, 164], [230, 172],
  [262, 180], [300, 166], [336, 174], [372, 162], [410, 170], [448, 172],
];

/** 每一格的山稜高度 */
function profile(points: Point[]) {
  let segment = 0;
  return Array.from({ length: RIDGE_W }, (_, x) => {
    while (x > points[segment + 1][0]) segment++;
    const [left, start] = points[segment];
    const [right, end] = points[segment + 1];
    return start + (end - start) * (x - left) / (right - left);
  });
}
const NEAR = profile(NEAR_RIDGE);
const wrap = (x: number) => ((Math.round(x) % RIDGE_W) + RIDGE_W) % RIDGE_W;
const lerp = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** 一座山拆成幾塊面，每塊面有自己的顏色或排線花紋；edges 是要描的稜線 */
function facesOf({ px, py, lx, rx }: Mountain) {
  const h = BASE_Y - py;
  const peak: Point = [px, py];
  const hook: Point = [px + 3, py + 3];
  const left: Point = [lx, BASE_Y];
  const right: Point = [rx, BASE_Y];
  // 主稜線：從峰頂往左下，中間轉一個彎
  const kink: Point = [px - (px - lx) * 0.16, py + h * 0.45];
  const foot: Point = [px - (px - lx) * 0.02 + 3, BASE_Y];
  // 支稜線：從左坡一半的地方往右下
  const shoulder = lerp(peak, left, 0.5);
  const spurKink: Point = [shoulder[0] + (px - lx) * 0.12, shoulder[1] + (BASE_Y - shoulder[1]) * 0.4];
  const spurFoot: Point = [shoulder[0] + (px - lx) * 0.2, BASE_Y];
  const faces: { poly: Point[]; paint: (x: number, y: number) => string }[] = [
    { poly: [left, peak, kink, foot], paint: litHatch },
    { poly: [shoulder, spurKink, spurFoot, left], paint: midHatch },
    { poly: [peak, hook, right, foot, kink], paint: shadowHatch },
  ];
  // 高的山頂有雪：左坡和右坡往下一小段，下緣鋸齒狀
  if (py < 104) {
    const snowL = lerp(peak, left, 0.15);
    const snowR = lerp(hook, right, 0.12);
    const onShadow = (x: number, y: number) => (x - px) * (kink[1] - py) - (y - py) * (kink[0] - px) > 0;
    faces.push({
      poly: [peak, hook, snowR, [px + 1, py + h * 0.14], [px - 3, py + h * 0.1], [kink[0] + 2, py + h * 0.18], snowL],
      paint: (x, y) => (onShadow(x, y) ? "#aab6d0" : (y + x) % 9 === 0 ? "#c9d3e8" : "#e3e9f5"),
    });
  }
  const edges: [Point, Point, string][] = [
    [left, peak, "#8394bd"], [peak, hook, "#2a3254"], [hook, right, "#2a3254"],
    [peak, kink, "#2d365a"], [kink, foot, "#2d365a"], [shoulder, spurKink, "#3a4570"], [spurKink, spurFoot, "#3a4570"],
  ];
  return { faces, edges };
}
/** 朝月光的面：淡色底，斷斷續續的橫向排線 */
const litHatch = (x: number, y: number) => (y % 4 === 0 && (x * 3 + y) % 11 < 6 ? "#4e5d88" : "#5b6b96");
/** 山腰：中間色，比較密的橫線 */
const midHatch = (x: number, y: number) => (y % 3 === 0 && (x + y) % 7 < 5 ? "#3f4b74" : "#4a5781");
/** 陰影面：深色底，交叉的斜線點 */
const shadowHatch = (x: number, y: number) =>
  (x + y) % 4 === 0 || ((x - y) % 6 === 0 && y % 2 === 0) ? "#2e375c" : "#38426a";

function drawRidges(ctx: CanvasRenderingContext2D, width: number) {
  let seed = 211;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const pixel = (color: string, x: number, y: number, w = 1, h = 1) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  ctx.clearRect(0, 0, width, RIDGE_H);
  // 舞台在畫布正中間；山只畫一組，在舞台中間（畫面再寬，兩側也只有近山和松林）
  const offset = Math.floor((width - RIDGE_W) / 2);
  const shifts = [offset];
  /** 每一欄最上面畫到哪裡（霧只畫在山的範圍裡） */
  const top = Array<number>(width).fill(RIDGE_H);

  /** 把多邊形一行一行填滿，邊緣是銳利的像素 */
  const fill = (poly: Point[], paint: (x: number, y: number) => string, dx: number) => {
    const ys = poly.map(p => p[1]);
    for (let y = Math.ceil(Math.min(...ys)); y <= Math.floor(Math.max(...ys)); y++) {
      const xs: number[] = [];
      poly.forEach((a, i) => {
        const b = poly[(i + 1) % poly.length];
        if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y)) xs.push(a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1]));
      });
      xs.sort((m, n) => m - n);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        for (let x = Math.round(xs[i] + dx); x < Math.round(xs[i + 1] + dx); x++) {
          if (x < 0 || x >= width) continue;
          pixel(paint(x - dx, y), x, y);
          top[x] = Math.min(top[x], y);
        }
      }
    }
  };
  /** 一格一格描直線 */
  const line = ([x0, y0]: Point, [x1, y1]: Point, color: string, dx: number) => {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= steps; i++) {
      const x = Math.round(x0 + (x1 - x0) * i / steps + dx);
      if (x >= 0 && x < width) pixel(color, x, Math.round(y0 + (y1 - y0) * i / steps));
    }
  };
  for (const dx of shifts) {
    for (const mountain of MOUNTAINS) {
      const { faces, edges } = facesOf(mountain);
      faces.forEach(face => fill(face.poly, face.paint, dx));
      edges.forEach(([a, b, color]) => line(a, b, color, dx));
    }
  }

  const crag = (x: number, size: number) => Math.round(size * (Math.sin(x / 3.7) + 0.7 * Math.sin(x / 8.3 + 1)));
  const near = Array.from({ length: width }, (_, x) => Math.round(NEAR[wrap(x - offset)]) + crag(x - offset + 40, 0.8));
  /** 描邊：上緣一格，陡坡時往下補滿到隔壁的高度，線才不會斷成一點一點 */
  const rim = (row: number[], x: number) =>
    Math.max(1, Math.max(row[x - 1] ?? row[x], row[x + 1] ?? row[x]) - row[x]);
  for (let x = 0; x < width; x++) {
    const sx = x - offset;
    // 山腳的霧：用平滑的波浪線分界，只畫在山的範圍裡
    const fog = 148 + Math.round(3 * Math.sin(sx / 23) + 2 * Math.sin(sx / 9));
    if (top[x] < RIDGE_H) pixel("#323d60", x, Math.max(top[x] + 2, fog), 1, RIDGE_H);
    // 近山
    pixel("#24314a", x, near[x], 1, RIDGE_H - near[x]);
    pixel("#33425f", x, near[x], 1, rim(near, x));
  }
  // 近山上的松樹：一層一層變寬的小三角形
  for (let x = 3; x < width; x += 3 + Math.floor(random() * 5)) {
    const treeHeight = 4 + Math.floor(random() * 9);
    const color = x % 3 === 0 ? "#1b273b" : "#172234";
    for (let y = 0; y < treeHeight; y++) {
      const half = Math.min(3, Math.floor(y / 2));
      pixel(color, x - half, near[x] + 4 - treeHeight + y, half * 2 + 1);
    }
  }
}

/** 山的畫布：量背景的寬高比決定畫布要幾格寬，螢幕大小改變時重畫 */
function Ridges() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(RIDGE_W);
  useEffect(() => {
    const sky = canvas.current?.parentElement;
    if (!sky) return;
    const measure = () => {
      const { width: w, height: h } = sky.getBoundingClientRect();
      if (w > 0 && h > 0) setWidth(Math.max(RIDGE_W, Math.round(RIDGE_H * w / h)));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(sky);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (context) drawRidges(context, width);
  }, [width]);
  return <canvas ref={canvas} className="break-camp-ridges" width={width} height={RIDGE_H} />;
}

/**
 * 中場休息的投影畫面：夜晚的探勘營地（中場可以排在時間軸上任何地方，也可以隨時插播）。
 * 接在交接動畫最後的戶外場景後面：星空、月亮、遠山、長著松樹的近山、草地，營火的火星往上飄。
 * - 左：木頭告示牌，QR code 釘在板子上，下面是網址和已加入人數
 * - 中：帳篷、營火，老胡（跟其他探勘畫面同一套造型）和五隻探勘裝扮的吉祥物圍著營火
 * - 右：野外筆記本，記下目前的排名與答對題數
 * 中場保持靜音（stageMusic.ts 在中場不放音樂）。
 */
export function BreakCamp({ view, url, joined }: { view: ScreenView; url: string; joined: number }) {
  const [qr, setQr] = useState<string | null>(null);
  useEffect(() => {
    QRCode.toDataURL(url, { margin: 2, width: 600 }).then(setQr, () => setQr(null));
  }, [url]);

  const [frame, setFrame] = useState(0);
  useEffect(() => {
    if (motionMode() === "reduce") return;
    const timer = window.setInterval(() => setFrame(n => n + 1), 220);
    return () => window.clearInterval(timer);
  }, []);

  return <main className="break-camp" aria-label={S.break.title}>
    {/* 背景鋪滿整個螢幕（比 16:9 寬時左右也有星空和山）；內容在中間的 16:9 舞台裡 */}
    <div className="break-camp-sky" aria-hidden="true">
      <i className="break-camp-band" />
      <i className="break-camp-stars" />
      <i className="break-camp-stars break-camp-stars-twinkle" />
      <i className="break-camp-shooting" />
      <i className="break-camp-moon" />
      <Ridges />
      <i className="break-camp-ground" />
    </div>
    <section className="break-camp-stage">
      <span className="break-camp-sparks" aria-hidden="true"><i /><i /><i /><i /></span>

      <section className="break-camp-sign" aria-label={S.lobby.join}>
        <header>
          <h1>{S.break.title}</h1>
          <p>{S.break.body}</p>
        </header>
        <div className="break-camp-board">
          <div className="break-camp-paper">
            {qr && <img src={qr} alt={S.lobby.qrAlt} />}
            <i /><i /><i /><i />
          </div>
        </div>
        <footer>
          <p className="break-camp-url">{url}</p>
          <p><Rich text={fill(S.lobby.joined, { n: joined })} /></p>
        </footer>
        <span className="break-camp-post" aria-hidden="true" />
      </section>

      <div className="break-camp-fire-glow" aria-hidden="true" />
      <div className="break-camp-tent" aria-hidden="true"><PixelSprite sprite={TENT} /></div>
      <div className="break-camp-fire" aria-hidden="true"><PixelSprite sprite={FIRE[frame % 2]} /></div>
      <div className="break-camp-professor" role="img" aria-label="老胡在營火旁休息">
        {/* 跟其他探勘畫面同一套老胡；面向營火，每隔一陣子敲兩下地質鎚 */}
        <Geologist action={frame % 45 >= 36 ? "hammer" : "idle"} flip hat="hard" />
      </div>
      <div className="break-camp-mascots" aria-label="五組吉祥物">
        {Object.values(groupMascots).map((who, index) => <div key={who} style={{ animationDelay: `${index * -0.6}s` }}>
          <PixelSprite sprite={portraits[who].explore} label={who} />
        </div>)}
      </div>

      <div className="break-camp-notes">
        <FieldNotebook standings={view.standings} history={view.history} stage="quiz"
          title={S.lobby.standings} note={S.break.notesNote} />
      </div>
    </section>
  </main>;
}
