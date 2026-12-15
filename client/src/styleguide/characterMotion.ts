import { toSprite } from "../components/PixelSprite.tsx";
import { characterRows, names, portraits, type Character } from "../components/characterArt.ts";

export const gestures: Record<Character, string> = {
  老胡: "揮手打招呼",
  小岩石: "舉起麥克風",
  小水晶: "晶面閃光",
  小火山: "噴出火星",
  小恐龍: "張嘴吼叫",
  雞爪骨頭標本: "腳趾打拍子",
  鸚鵡螺: "吐泡泡",
};

// 每格 125 毫秒。兩種服裝共用節奏，角色之間錯開出場。
const beats = [1, 2, 3, 3, 2, 1, 2, 3, 2, 1] as const;
const rising = [1, 1, 2, 2, 3, 1, 1, 2, 2, 3] as const;
type Pose = "still" | "rest" | "blink" | "restBlink" | 1 | 2 | 3;

export function poseAt(who: Character, tick: number, replay = false): Pose {
  const index = names.indexOf(who);
  const time = replay ? tick : tick + index * 11;
  const beat = replay ? tick : time % (57 + index * 2) - 32;
  if (beat >= 0 && beat < beats.length) {
    return who === "鸚鵡螺" || who === "小火山" ? rising[beat] : beats[beat];
  }
  const rest = time % 18 >= 11;
  if (time % 27 === 7) return rest ? "restBlink" : "blink";
  return rest ? "rest" : "still";
}

// 逐格補畫變動部位。空格保留原色，句點擦除，配件跟著身體一起動。
function draw(who: Character, festive: boolean, pose: Pose) {
  const rows = characterRows(who, festive).map(row => [...row]);
  function stamp(x: number, y: number, ...lines: string[]) {
    lines.forEach((line, j) => [...line].forEach((color, i) => {
      if (color !== " ") rows[y+j][x+i] = color;
    }));
  }
  if (pose === "blink" || pose === "restBlink") {
    switch (who) {
      case "老胡": stamp(7, 9, "sss  sss", "ooo  ooo"); break;
      case "小岩石": stamp(4, 9, "nn   nn", "oo   oo"); break;
      case "小水晶": stamp(7, 8, "cc cc", "oo oo"); break;
      case "小火山": stamp(5, 10, "nn    nn", "oo    oo"); break;
      case "小恐龍": stamp(9, 5, "ee", "oo"); break;
      case "雞爪骨頭標本": stamp(7, 21, "oo  oo"); break;
      case "鸚鵡螺": stamp(3, 11, "ss  ss", "oo  oo"); break;
    }
  }
  if (pose === "rest" || pose === "restBlink") {
    // 呼氣只收一格，鞋底、腳趾與觸手留在原位。
    const waist: Record<Character, number> = {
      老胡: 18, 小岩石: 14, 小水晶: 13, 小火山: 14, 小恐龍: 13,
      雞爪骨頭標本: 14, 鸚鵡螺: 15,
    };
    rows.splice(waist[who], 1);
    rows.unshift(Array(rows[0].length).fill("."));
  }
  if (typeof pose === "number") {
    switch (who) {
      case "老胡":
        stamp(3, 18, "..ob", "..ob", "..ob");
        if (pose === 1) stamp(0, 16, "  oo", " osso", " oSSbo", "  obbo", "   oo");
        if (pose === 2) stamp(0, 14, " oo", "osso", "osso", " obbo", "  obbo", "   obbo", "    oo");
        if (pose === 3) stamp(0, 13, "  oo", " osso", " osso", " obbo", "  obo", "  obbo", "   obbo", "    oo");
        break;
      case "小岩石": {
        stamp(15, 6, ".....",".....",".....",".....",".....",".....");
        stamp(15, 6-pose, " ooo ", "oyyyo", "oyyao", " oao ");
        stamp(16, 10-pose, "o", "o");
        stamp(15, 9, " o", "oo", "o");
        if (pose === 3) stamp(0, 8, "oo", "ono", "oNo", ".o", "..", "..");
        break;
      }
      case "小水晶": {
        const x = pose === 3 ? 18 : 3;
        const y = pose === 3 ? 4 : 3;
        stamp(x-1, y-1, " y ", pose === 2 ? "y*y" : " * ", " y ");
        stamp(6, 4+pose, "qqq");
        if (pose === 2) stamp(1, 3, "*");
        break;
      }
      case "小火山":
        stamp(6, 0, "........", "........", "........", "........");
        if (pose === 1) stamp(7, 1, "  gg", " gggo", "  ry");
        if (pose === 2) stamp(5, 0, "    y", " r  y  r", "  rryyr", "   yyr");
        if (pose === 3) stamp(3, 0, " r    y    r", "   y    r", "      r   y", "  r  yyr");
        stamp(8, 13, "mo");
        break;
      case "小恐龍":
        stamp(1, 8, "oooooo", "orrrro", " oeeeo", "  ooo");
        if (pose > 1) stamp(1, 9, "o*mmmo", " omrro", " oeeeo", "  ooo");
        if (pose === 3) {
          stamp(1, 9, "o*mmmo", " ommmo", "  orro", "  oeeo", "   oo");
          stamp(16, 8, " y", "  y", " y");
        }
        break;
      case "雞爪骨頭標本":
        // 先翹前趾再落下，腳背上的臉固定不動。
        stamp(1, 22, ".....", ".....", "....");
        if (pose === 1) stamp(1, 21, " ooo", "ot**to", " oooo");
        if (pose === 2) stamp(1, 20, " ooo", "ot**o", " oott", "   oo");
        if (pose === 3) stamp(1, 19, "  oo", " oto", "  o*o", "   ot", "    o");
        break;
      case "鸚鵡螺":
        if (pose === 1) stamp(0, 8, " c", "c*c");
        if (pose === 2) stamp(0, 5, " cc", "c *c", " cc");
        if (pose === 3) stamp(0, 1, " cc", "c *c", "c  c", " cc", " ", "  c");
        stamp(4, 14, "omo");
        stamp(1, 16, pose === 2 ? "oososoososo" : "osoosoososo");
        break;
    }
  }
  return toSprite(rows.map(row => row.join("")));
}

// 相同姿勢只畫一次，圖鑑和放大視窗可共用。
const frames = new Map<string, ReturnType<typeof toSprite>>();
export function frameFor(who: Character, festive: boolean, pose: Pose) {
  if (pose === "still") return portraits[who][festive ? "christmas" : "explore"];
  const key = [who, festive, pose].join("/");
  if (!frames.has(key)) frames.set(key, draw(who, festive, pose));
  return frames.get(key)!;
}
