import { toSprite } from "./PixelSprite.tsx";

// 和原版老胡共用色盤。每個字元代表一格，句點是透明背景。
export const names = ["老胡", "小岩石", "小水晶", "小火山", "小恐龍", "雞爪骨頭標本", "鸚鵡螺"] as const;
export type Character = typeof names[number];

// 帽沿貼近眉眼，上方留白讓兩款造型的腳底維持相同高度。
function professor(festive: boolean, navy = false) {
  const hat = festive ? [
    "....ooooooo.....",
    "...orrrrrrroooo.",
    "..orrrrrrrmmo**o",
    "..orrrrrrrmmooo.",
    ".oo**********oo.",
  ] : [
    "....oooooooo....",
    "...oyyyyyyyyo...",
    "..oyy*yyyyyyyo..",
    "..oyyyyyyyyyyo..",
    ".ooYYYYYYYYYYoo.",
  ];
  const head = [
    ".ohhhshhhhshhho.",
    ".ohssossssossho.",
    ".oSsosossososSo.",
    ".ossSssssssSsso.",
    "..oSsossssosSo..",
    "...ossoooosso...",
    "....oSSSSSSo....",
    ".....oooooo.....",
  ];
  const rows = [
    ...Array<string>(3).fill("......................"),
    ...[...hat, ...head].map(row => "..." + row + "..."),
    ".....obbbbbbbbbbo.....",
    "....obbBbbbbbbBbbo....",
    "...obbbBbbbbbbBbbbowo.",
    "...osbbBbbbbbbBbbsowo.",
    "...osSbBbbbbbbBbSsowo.",
    ".....oobbbbbbbboo..wo.",
    "......okkkkkkkko...wo.",
    "......okkkookkko...wo.",
    "......okkkookkko...wo.",
    "......okkkookkko...wo.",
    "......okkkookkkoggggGo",
    ".....ooooo..ooooo.ooo.",
  ];
  if (!navy) return rows;
  return rows.map((row, index) => {
    const recolored = row.replaceAll("b", "D").replaceAll("B", "F").replaceAll("h", "H");
    if (index < 17 || index > 21) return recolored;
    return recolored.slice(0, 10) + "Z" + recolored.slice(11);
  });
}

const friends = {
  小岩石: [
    "....................",
    "....................",
    "....................",
    "....................",
    ".......oooo.........",
    ".....oouuuno........",
    "....ounnnnnno...ooo.",
    "...ounnnnnnnno.oyyyo",
    "...onnnnnnnnNo.oyyao",
    "..onnonnnnonNo..oao.",
    "..onnonnnnonNNo.oo..",
    ".oonnnnnnnnnNNooo...",
    "ononnnooonnnNono....",
    "oNonnnnnnnnNNNo.....",
    ".ooNNNNNNNNNNo......",
    "...oooooooooo.......",
    "....oNo..oNo........",
    "...oooo..oooo.......",
    "....................",
    "....................",
  ],
  小水晶: [
    "....................",
    ".........o..........",
    "........oqo.........",
    ".......oqqco........",
    "......oqqccbo.......",
    ".....oqqccccbo......",
    ".....oqcccccbo......",
    "..o..oqcccccbo..o...",
    ".oqo.occoccobo.oqo..",
    ".oqcooccoccoboocbo..",
    ".occboccccccbocbbo..",
    ".occboccooccbocbbo..",
    "..ocboccccccbocbo...",
    "..obboccccccbobbo...",
    "...obbbbbbbbbbbo....",
    "....ooooooooooo.....",
    "......oo...oo.......",
    ".....ooo...ooo......",
    "....................",
    "....................",
  ],
  小火山: [
    "..........oo........",
    "........ooggo.......",
    ".......oggggo.......",
    "........ogo.........",
    "......ooooooo.......",
    ".....oryyyyyro......",
    ".....orrryrrro......",
    "....ornnrrnNro......",
    "....onunnnnNNro.....",
    "...onunnnnnnNNo.....",
    "...onnonnnnonNNo....",
    "..onnnonnnnonNNo....",
    ".oonnnnnnnnnnNNoo...",
    "ononnnnooonnnNNono..",
    ".oNNNNNNNNNNNNNNo...",
    "..oooooooooooooo....",
    ".....oo.....oo......",
    "....ooo.....ooo.....",
    "....................",
    "....................",
  ],
  小恐龍: [
    "....................",
    "....................",
    "........oooo........",
    "......ooeeeeooo.....",
    ".....oeeeeeeeoro....",
    "..oooeeeeeoeeoo.....",
    ".oeeeeeeeeoeeoro....",
    ".oeoeeeeeeeeeoo.....",
    ".oeeeeeeeeeeeoro....",
    "..oooooeeeeeoo......",
    "......osseeeoro.....",
    ".....osssoeeeoo..oo.",
    ".....ossoeeeeeoooeo.",
    ".....osssoeeeeeeeo..",
    "......osssseeeeeo...",
    "......oeeoooeeoo....",
    "......oeo..oeo......",
    ".....oooo.oooo......",
    "....................",
    "....................",
  ],
  // 參考照片右邊的標本。三段長骨交錯彎折，表情在爪趾交會的腳背。
  雞爪骨頭標本: [
    "...............ooo..",
    "..............o***o.",
    ".............o**tto.",
    "............o*tooo..",
    "...........o*to.....",
    "..........o*to......",
    ".........o**to......",
    "........o***to......",
    "........ottto.......",
    ".........o**to......",
    ".........o*to.......",
    "..........o*to......",
    "...........o*to.....",
    "............o*to....",
    "............o*to....",
    ".............o**oo..",
    ".............o***to.",
    "............o*ttto..",
    "...........o**ooo...",
    "..........o*to......",
    ".......o****to.oo...",
    "......o*o**o*ooto...",
    "..ooooo**oo***oo....",
    ".ot**t******oo......",
    "..ooooo*too*o.......",
    ".....o*to.o*o.......",
    "....oto...oto.......",
    "...oo.....oo........",
  ],
  鸚鵡螺: [
    "....................",
    ".........ooooo......",
    ".......oo*rr**oo....",
    "......or**r***rro...",
    ".....o**ooooo**rro..",
    ".....o*o*****o***o..",
    "....orro**oo**orrro.",
    "....o*o**o*o**o***o.",
    "....o*o***oo**o***o.",
    "...oooooo****o*rrro.",
    "..ossssssoooo***ro..",
    ".ossosssosso**r*o...",
    ".ossosssosso*rro....",
    ".osssssssssoooo.....",
    "..ossoosssso........",
    "..osssssssso........",
    ".osoosoososo........",
    ".oo.oo.oo.oo........",
    "....................",
    "....................",
  ],
};

const extras: Record<keyof typeof friends, [number,number,string[]]> = {
  小岩石: [3,0,["....ooooo...", "...orrrrroo.", "..orrrrmo**o", ".orrrrrrmoo.", "o********o..", ".oooooooo..."]],
  小水晶: [10,2,["oo...oo","oroooro","orryrro","oroooro","oo...oo"]],
  小火山: [2,13,[".rr..............","r*rr..........rr.","..rr*rr*rr*rr*r..",".............rr..",".............**..",".............rr.."]],
  小恐龍: [6,0,[".w..w..w..w",".w.ww..ww.w",".www....www","..w......w.","..rrrrrrrr." ]],
  雞爪骨頭標本: [9,10,[
    "....ey.",
    ".ree...",
    "e......",
    "ce.....",
    "..ey...",
    "....ee.",
    "......r",
    ".....e.",
    "..cee..",
    ".e.....",
    "y......",
  ]],
  鸚鵡螺: [4,1,[".....eeeee....","...eeyeereee..","..ree.....eye.",".ee.........ee",".ye.........er","ee...........e","er...........y"]],
};

export function characterRows(who: Character, festive: boolean) {
  if (who === "老胡") return professor(festive);
  const rows = friends[who].map(row => [...row]);
  if (festive) {
    const [x,y,accessory] = extras[who];
    accessory.forEach((row,j) => [...row].forEach((color,i) => {
      if (color !== ".") rows[y+j][x+i] = color;
    }));
  }
  return rows.map(row=>row.join(""));
}

function professorSprite(festive: boolean, navy = false) {
  const sprite = toSprite(professor(festive, navy));
  // 黃底也畫在白色亮點底下，縮放時兩條路徑交界不會透出深色背景。
  if (!festive) sprite.d.y += sprite.d["*"];
  return sprite;
}

export const navyProfessor = {
  explore: professorSprite(false, true),
  christmas: professorSprite(true, true),
};

export const portraits = Object.fromEntries(names.map(who => [
  who, who === "老胡"
    ? {explore: professorSprite(false), christmas: professorSprite(true)}
    : {explore: toSprite(characterRows(who,false)), christmas: toSprite(characterRows(who,true))}
])) as Record<Character, Record<"explore"|"christmas", ReturnType<typeof toSprite>>>;
