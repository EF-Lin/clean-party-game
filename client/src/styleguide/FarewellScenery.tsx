import { useEffect, useRef } from "react";

const width = 448;
const height = 252;
type Point = readonly [x: number, y: number];

const distantRidge: Point[] = [
  [0, 156], [26, 145], [43, 129], [57, 135], [86, 110], [109, 122], [142, 147],
  [174, 159], [204, 149], [228, 151], [265, 128], [284, 136], [318, 104],
  [335, 116], [354, 124], [372, 144], [400, 153], [421, 140], [448, 145],
];
const nearRidge: Point[] = [
  [0, 171], [24, 166], [46, 175], [77, 170], [108, 180], [137, 184], [166, 176],
  [197, 163], [224, 170], [247, 178], [273, 181], [305, 168], [332, 172],
  [360, 180], [389, 168], [417, 161], [448, 165],
];
const pathTop = 207;
const pathBottom = 237;

function profile(points: Point[]) {
  let segment = 0;
  return Array.from({ length: width }, (_, x) => {
    while (x > points[segment + 1][0]) segment++;
    const [left, start] = points[segment];
    const [right, end] = points[segment + 1];
    return Math.round(start + (end - start) * (x - left) / (right - left));
  });
}

function drawScenery(ctx: CanvasRenderingContext2D) {
  let seed = 137;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  function pixel(color: string, x: number, y: number, w = 1, h = 1) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }

  const sky = ctx.createLinearGradient(0, 0, 0, 180);
  sky.addColorStop(0, "#131b32");
  sky.addColorStop(1, "#23334f");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);
  for (let i = 0; i < 96; i++) {
    const x = Math.floor(random() * width);
    const y = Math.floor(random() * 158);
    const bright = i % 13 === 0;
    pixel(bright ? "#d2c5a2" : i % 3 === 0 ? "#8d9fb8" : "#536c8c", x, y, bright ? 2 : 1);
  }

  for (let y = -15; y <= 15; y++) {
    const half = Math.floor(Math.sqrt(15.5 ** 2 - y ** 2));
    pixel("#c4aa81", 382 - half, 51 + y, 2 * half + 1);
    if (y < 12) pixel("#eddbad", 380 - Math.max(0, half - 2), 51 + y, Math.max(1, 2 * half - 1));
  }
  pixel("#e0c998", 376, 50, 6, 2);
  pixel("#e0c998", 384, 56, 4, 2);

  const far = profile(distantRidge);
  const near = profile(nearRidge);
  for (let x = 0; x < width; x++) {
    pixel("#35435e", x, far[x], 1, height - far[x]);
    pixel("#303d57", x, far[x] + 5 + Math.floor(random() * 4), 1, height - far[x]);
    pixel("#232f45", x, near[x], 1, height - near[x]);
  }

  for (let x = 3; x < width; x += 3 + Math.floor(random() * 5)) {
    const treeHeight = 3 + Math.floor(random() * 8);
    const color = x % 3 === 0 ? "#233345" : "#202d3e";
    for (let y = 0; y < treeHeight; y++) {
      const half = Math.min(3, Math.floor(y / 2));
      pixel(color, x - half, near[x] + 4 - treeHeight + y, half * 2 + 1);
    }
  }

  pixel("#272b36", 0, 191, width, height - 191);
  pixel("#655a51", 0, pathTop, width, pathBottom - pathTop);
  pixel("#75685a", 0, pathTop + 1, width, 2);
  pixel("#4b4649", 0, pathBottom - 2, width, 2);
  for (let i = 0; i < 460; i++) {
    const x = Math.floor(random() * (width - 5));
    const inPath = i < 320;
    const y = inPath ? pathTop + 4 + Math.floor(random() * (pathBottom - pathTop - 8)) : 193 + Math.floor(random() * 57);
    if (inPath || y < pathTop - 1 || y > pathBottom + 1) {
      pixel(inPath ? i % 3 ? "#706257" : "#574f4c" : "#353947", x, y, 1 + Math.floor(random() * 4));
    }
  }
}

export function FarewellScenery() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (context) drawScenery(context);
  }, []);

  return <canvas ref={canvas} className="farewell-scenery" width={width} height={height} aria-hidden="true" />;
}
