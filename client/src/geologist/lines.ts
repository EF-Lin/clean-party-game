/**
 * 老胡的台詞。每個情境一組，畫面會從裡面隨機挑一句。
 * 想改、想加台詞：直接改下面的文字就好，一行一句（記得用雙引號包起來、句尾加逗號）。
 * 第一版由 Claude 寫，請隨意刪改。
 */
export const LINES = {
  /** 大廳：等大家掃 QR code 加入 */
  lobby: [
    "掃一下 QR code，跟我下去探勘！",
    "安全帽戴好了嗎？今天要往地底挖。",
    "野帳本、地質鎚、羅盤，裝備檢查完畢。",
    "人到齊就出發，露頭不等人的。",
    "這棟系館底下的地層，我比誰都熟。",
  ],
  /** 出題：照片出現、開始倒數 */
  question: [
    "這塊露頭在哪裡呢？",
    "仔細看，答案就寫在岩石上。",
    "憑你的野外直覺，點下去！",
    "別只看照片，想想它在哪一層樓。",
    "頭燈電量有限，動作要快。",
  ],
  /** 時間到 */
  locked: ["時間到！放下羅盤。", "收工收工，先敲晶洞抽代表。", "停筆！野帳本交上來。"],
  /** 揭曉正解 */
  reveal: [
    "答案揭曉！誰的定位最準？",
    "差一點點……就差一個斷層的距離。",
    "有人跑到隔壁地層去了喔。",
    "定位這麼準，畢業考沒問題了。",
  ],
  /** 抽人（敲晶洞） */
  draw: ["來敲晶洞，看看是誰！", "一鎚下去，命運揭曉。", "裡面是什麼礦物呢……"],
  /** 排行榜 */
  leaderboard: ["地殼抬升！名次大洗牌。", "差距還很小，隨時會逆衝上來。", "穩住，別被滑脫了。"],
  /** 總結算 */
  final: ["挖到地心了！來看最後的結果。", "辛苦了，這趟探勘收穫滿滿。", "標本箱打開囉！"],
  /** 題與題之間的空檔 */
  idle: [
    "走快一點，下一個露頭在前面。",
    "要不要喝口水？野外要記得補水。",
    "你知道嗎？方解石滴稀鹽酸會冒泡。",
    "黃鐵礦又叫愚人金，別被騙了。",
    "三葉蟲在古生代末就絕跡了，可惜。",
  ],
} as const;

/** 手機上的老胡台詞（等待畫面、結果畫面）。總結算的台詞不能透露冠軍 */
export const PHONE_LINES = {
  /** 大廳：選好名字、等開始 */
  lobby: ["裝備帶齊了，等主持人一聲令下。", "看前面的投影幕，題目會出現在那裡。", "等一下用地圖定位，記得先選對樓層。"],
  /** 已送出，等其他人 */
  question: ["答案收到了，野帳本記下來囉。", "等等其他隊員。", "送出就不能改了，相信自己的直覺。"],
  /** 抽人中 */
  draw: ["我在敲晶洞了，看前面！", "誰會被敲出來呢……"],
  /** 排行榜 */
  leaderboard: ["休息一下，準備往下一層挖。", "名次還會變，別放鬆。", "隊伍的分數靠大家撐著。"],
  /** 總結算 */
  final: ["挖到地心了！看前面的結果。", "這趟探勘辛苦大家了。"],
  /** 被抽中、為組爭光 */
  cheer: ["幹得好！全隊靠你了。", "這一鎚敲得漂亮！"],
} as const;

export type PhoneLineKey = keyof typeof PHONE_LINES;

/** 片尾退休彩蛋：老胡最後停下來、揮手說的一句話（使用者提供，想改直接改這裡） */
export const RETIREMENT_LINE = "下課啦。石頭可以帶走，作業就免了！";

/** 往下挖時遇到的構造：名稱與老胡的台詞 */
export const STRUCTURES = {
  fold: { name: "褶皺帶", lines: ["地層被擠得彎彎曲曲，這是褶皺。", "背斜、向斜，一上一下。"] },
  faultBendFold: {
    name: "斷層彎曲褶皺",
    lines: ["斷層一轉彎，上面的地層就跟著彎。", "這種褶皺是斷層推出來的。"],
  },
  thrust: {
    name: "逆衝斷層帶",
    lines: ["咦？老的地層跑到新的上面了！", "逆衝斷層，地層重複出現。"],
  },
  ramp: { name: "斷坡", lines: ["斷層從這裡往上跳一階。", "沿著斷坡爬上去，換到上面那層滑脫面。"] },
  detachment: {
    name: "滑脫斷層",
    lines: ["最深的滑脫面到了，上下兩邊各走各的。", "上面再怎麼變形，下面都不受影響。"],
  },
} as const;

export type LineKey = keyof typeof LINES;
export type StructureKind = keyof typeof STRUCTURES;
/** 往下挖的順序：題數多少都平均分配到這幾種構造 */
export const STRUCTURE_ORDER: StructureKind[] = ["fold", "faultBendFold", "thrust", "ramp", "detachment"];

/** 隨機挑一句；給 seed（例如題號）時，同一個 seed 每次挑到同一句，重新整理也不會換 */
export function pickLine(list: readonly string[], seed?: number): string {
  const i = seed === undefined ? Math.floor(Math.random() * list.length) : Math.abs(seed) % list.length;
  return list[i];
}

/** 第 qIndex 題（從 0 開始）、總共 qTotal 題時，正在挖的是哪一種構造 */
export function structureFor(qIndex: number, qTotal: number): StructureKind {
  if (qTotal <= 0 || qIndex < 0) return STRUCTURE_ORDER[0];
  const k = Math.floor((qIndex / qTotal) * STRUCTURE_ORDER.length);
  return STRUCTURE_ORDER[Math.min(k, STRUCTURE_ORDER.length - 1)];
}
