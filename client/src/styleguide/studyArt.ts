// 以 480 × 270 格繪製研究室。全部使用整格色塊，放大投影仍保有像素邊緣。
// lobby = false 時保留電視、黑板與標題牌（皆留空不填文字／QR），僅略過電視下方的加入提示條，供反向銜接動畫共用同一個房間。
export function drawStudy(canvas: HTMLCanvasElement, { lobby = true }: { lobby?: boolean } = {}) {
  const ctx = canvas.getContext("2d")!;
  const ink = "#231525", wood = "#8f4632", rim = "#db8448", dark = "#512632";
  const gold = "#ffc454", light = "#ffec9c", cream = "#fff4d3", snow = "#daefff";
  const red = "#ca3540", wine = "#7f2033", fir = "#123b3e", green = "#21705b";
  const r = (x:number,y:number,w:number,h:number,c:string) => {
    ctx.fillStyle = c;
    ctx.fillRect(Math.round(x),Math.round(y),w,h);
  };
  // 不規則的木紋、雪花與針葉固定在同一位置。
  let seed = 77;
  const rand = (n:number) => {
    seed = (seed * 16807) % 2147483647;
    return Math.floor(seed / 2147483647 * n);
  };
  function panel(x:number,y:number,w:number,h:number,c:string,d=2) {
    r(x+d,y,w-d*2,h,c);
    r(x,y+d,w,h-d*2,c);
  }
  function line(x:number,y:number,a:number,b:number,c:string,s=1) {
    const n = Math.max(1,Math.abs(a-x),Math.abs(b-y));
    for(let i=0;i<=n;i++) r(x+(a-x)*i/n,y+(b-y)*i/n,s,s,c);
  }
  function star(x:number,y:number,c=light) {
    r(x-2,y,5,1,c); r(x,y-2,1,5,c); r(x-1,y-1,3,3,c); r(x,y,1,1,cream);
  }
  function plank(x:number,y:number,w:number,h:number) {
    r(x,y,w,h,ink); r(x+1,y+1,w-2,h-2,wood);
    r(x+1,y+1,w-2,1,rim); r(x+1,y+h-2,w-2,1,dark);
    for(let i=0;i<w/12;i++) r(x+2+rand(w-10),y+2+rand(h-4),2+rand(6),1,"#a85b36");
  }
  function bulb(x:number,y:number,c:string) {
    panel(x-3,y-3,7,7,"#ffbd401d");
    r(x-1,y-1,3,3,c); r(x-1,y-1,1,1,cream);
  }
  function gift(x:number,y:number,w:number,h:number,c:string,b:string) {
    const m=x+Math.floor(w/2);
    const small=w<18, lid=small?4:6;
    const shade=b===gold?"#c77632":"#d49c77";
    const pattern=c===wine?0:c===red?1:2;
    // 包裝紙的點、斜紋與方格都用整格畫，外輪廓留兩格深色。
    r(x,y,w,h,ink);r(x+2,y+2,w-4,h-4,c);
    for(let i=2;i<w-2;i++)for(let j=lid;j<h-2;j++){
      const mark=pattern===0 ? i%5<2 && j%5<2 :
        pattern===1 ? (i+j)%6<2 : i%5===0 || j%5===0;
      if(mark)r(x+i,y+j,1,1,pattern===0?"#eb9369":"#fff3c745");
    }
    r(x+w-5,y+lid,3,h-lid-2,"#32163250");
    r(x+2,y+lid,w-4,2,"#29153188");
    r(x-1,y,w+2,lid,ink);r(x,y+1,w,lid-3,c);
    r(x+1,y+1,w-2,1,"#fff2ca90");
    r(m-2,y+1,4,h-3,shade);r(m-2,y+1,3,h-4,b);
    r(m-2,y+lid-1,4,1,shade);
    // 蝴蝶結的兩個環左右對稱，中間露出深色空隙。
    const loop=small?["ooo","obo","oob"]:[".oooo","obbbo","obooob",".obbbb","..oooo"];
    for(const s of [-1,1])loop.forEach((row,j)=>[...row].forEach((p,i)=>{
      if(p!==".")r(m+s*(loop.length+1-i),y-loop.length+j,1,1,p==="o"?ink:b);
    }));
    r(m-2,y-3,5,4,ink);r(m-1,y-2,3,2,b);r(m-1,y-2,1,1,light);
  }
  // 木牆、屋梁、護牆板與地板
  r(0,0,480,270,"#613036");
  for(let i=0;i<15;i++){
    const y=i*11;
    r(0,y,480,10,["#8c4335","#934a39","#844036"][i%3]);
    r(0,y,480,1,"#ad593d");
    for(let j=0;j<30;j++) r(rand(480),y+2+rand(7),rand(14)+2,1,"#723532");
  }
  for(let x=0;x<480;x+=12) plank(x,158,13,48);
  plank(0,155,480,7); plank(0,199,480,9);
  for(const x of [0,81,133,334,470]) plank(x,0,11,205);
  plank(0,0,480,12);
  for(let i=0;i<7;i++){
    const y=208+i*10;
    r(0,y,480,10,["#995032","#a75d39","#874334"][i%3]);
    r(0,y,480,1,dark);r(0,y+1,480,1,"#c67544");
    for(let x=rand(80);x<480;x+=78+rand(25)) r(x,y,1,10,dark);
    for(let j=0;j<32;j++)r(rand(480),y+2+rand(7),3+rand(16),1,wood);
  }
  // 編織地毯
  for(let x=72;x<413;x+=4) r(x,219,2,47,"#e8ad69");
  panel(68,222,350,41,dark,6);panel(72,223,342,38,wine,5);
  panel(78,226,330,32,"#d8834a",4);panel(80,228,326,28,"#a52e38",4);
  for(let x=85;x<403;x+=10) {
    for(const y of [231,252]) {
      r(x,y,5,1,gold); r(x+1,y-1,3,3,gold); r(x+2,y,1,1,wine);
    }
  }
  // 窗外的雪山與冷杉
  plank(9,20,74,85);r(14,25,64,75,ink);
  for(let i=0;i<5;i++)r(16,27+i*14,60,14,["#18234b","#243461","#2c4677","#406999","#7199b8"][i]);
  panel(54,33,13,13,cream,3);panel(58,31,12,12,"#243461",3);
  for(let x=16;x<=75;x++){
    const y=55+Math.floor(Math.abs(x-35)*.78);
    r(x,y,1,98-y,"#475886");r(x,y,1,4+rand(6),"#9cb9e0");
  }
  for(const [x,y] of [[21,58],[35,70],[62,65],[71,52],[51,76]]) {
    for(let j=0;j<4;j++)for(let k=0;k<9;k++) {
      const w=Math.floor(k*.68)+j;
      r(x-w,y+j*6+k,w*2+1,1,k<4?snow:"#233858");
    }
  }
  for(let i=0;i<90;i++)r(17+rand(58),28+rand(66),1,1,snow);
  r(15,94,62,5,snow);plank(44,24,5,77);r(15,59,62,3,dark);
  for(let i=0;i<78;i++){
    const w=5+Math.floor(Math.abs(i-48)*.31);
    for(const x of [8,84-w]){
      r(x,23+i,w,1,wine);r(x+2,23+i,3,1,red);
      if(w>10)r(x+8,23+i,2,1,"#ac2935");
    }
  }
  r(8,70,8,4,gold);r(76,70,8,4,gold);plank(5,99,82,7);
  // 右上方的地質圖與藏書
  plank(345,14,50,46);r(349,18,42,38,"#efce8a");
  for(let j=0;j<38;j++){
    const x=363+Math.round(5*Math.cos(j/6));
    r(x,18+j,7,1,"#90a575"); r(x+8,18+j,4,1,"#bc6748");
    r(x+13,18+j,4,1,"#ca994a");
  }
  line(353,50,385,21,dark);r(352,21,7,1,wood);r(352,23,4,1,wood);
  plank(396,13,75,48);r(400,17,67,41,ink);
  const books = [red,"#3a7871","#536191",wine,"#bd732e","#874669"];
  for(let x=428;x<460;){
    const w=4+rand(4),h=20+rand(15);
    r(x,58-h,w,h,books[rand(6)]);r(x,60-h,w,1,gold);r(x,53,w,1,gold);
    r(x+1,63-h,1,h-12,"#ffddad55");x+=w+1;
  }
  plank(342,57,132,7);
  // 研究室黑板（文字與人數由 StudyRoom.tsx 的 SVG 疊上；lobby = false 時維持空白黑板）
  r(343,72,128,130,dark);plank(341,69,129,130);
  r(346,74,119,119,ink);r(348,76,115,115,"#143c3c");
  r(351,78,110,111,"#1b4742");
  for(let i=0;i<130;i++) r(352+rand(104),80+rand(107),rand(4)+1,1,"#26504a");
  if (lobby) {
    r(355,101,101,1,"#a3c6a5");
    for(let y=120;y<=177;y+=17) for(let x=356;x<457;x+=3)r(x,y,1,1,"#507162");
  }
  plank(338,193,135,7);r(432,191,11,2,cream);r(446,190,8,3,"#f9ab94");
  // 壁爐石磚
  panel(6,116,82,99,ink);
  for(let j=0;j<11;j++)for(let x=8;x<86;x+=13){
    r(x,118+j*8,12,7,["#844038","#ae5140","#974535"][rand(3)]);
    r(x,118+j*8,12,1,"#c26a48");
  }
  panel(19,149,56,60,dark,6);panel(22,152,50,55,ink,6);
  for(let j=0;j<4;j++)panel(24+j*4,166+j*6,46-j*8,37-j*6,["#481e27","#722328","#a93721","#e0571e"][j],5);
  line(27,202,60,196,wood,5);line(34,196,62,202,dark,5);
  for(let i=0;i<22;i++)r(27+rand(39),196+rand(10),2,1,rand(2)?gold:"#ff6937");
  plank(2,112,89,9);plank(2,208,90,9);
  for(const x of [13,39,66]){
    r(x,121,2,5,ink);r(x,124,10,14,wine);panel(x,133,15,8,red);
    r(x,124,8,12,red);r(x-1,123,12,4,cream);r(x+11,134,3,5,cream);
  }
  for(const x of [17,25,70]){r(x,104,4,8,cream);bulb(x+2,101,gold);}
  // 冷杉、燈串、星星
  r(109,156,8,44,dark);
  for(let j=0;j<5;j++) {
    const y=66+j*17;
    for(let k=0;k<40;k++){
      const w=Math.floor(k*(.36+.12*j));
      r(113-w,y+k,2*w+1,1,k>33?fir:k<7?"#49976a":green);
      if(k>10) r(113+Math.floor(w/3),y+k,Math.ceil(w*.65),1,"#195550");
      if(k>26)for(let t=0;t<5;t++)r(113-w+rand(2*w),y+k,2,1,fir);
    }
    const w=10+4*j;
    for(let i=-w;i<=w;i++){
      const h=y+28-Math.floor(7*(i/w)**2);
      r(113+i,h,1,1,"#e89b42");
      if((i+w)%8===0)bulb(113+i,h+1,[gold,"#ff5757","#97edee"][rand(3)]);
    }
  }
  for(const [x,y,c] of [[114,87,red],[104,124,gold],[122,133,red],[99,144,red],[118,152,gold],[131,156,red],[126,168,cream]] as const){
    r(x,y-4,1,2,wood);panel(x-2,y-2,5,6,c,1);r(x-1,y-1,1,1,cream);
  }
  for(let j=0;j<16;j++) {
    const w=[0,0,1,1,2,8,7,6,5,4,4,5,5,3,1,0][j];
    r(113-w,56+j,2*w+1,1,gold);
  }
  r(112,70,3,2,green);
  star(113,64,cream);
  gift(125,182,24,22,red,gold);gift(133,170,15,12,"#548a93",cream);
  // 老胡的高背扶手椅
  panel(70,151,49,84,ink,5);panel(72,153,45,78,wine,4);
  panel(75,154,38,59,red,5);panel(79,157,32,52,"#9a2634",4);
  for(const x of [74,109]) {
    r(x,231,6,8,dark);panel(x-4,199,15,30,ink);
    panel(x-3,200,13,27,wine);panel(x-3,200,13,8,"#e35645");
    r(x+1,213,3,3,gold);
  }
  r(84,216,22,9,red);r(84,224,22,3,dark);
  // 舞台中央的木殼電視，側面留給選台旋鈕與喇叭（QR code 由 StudyRoom.tsx 疊上）
  panel(149,207,184,17,ink);plank(147,211,186,10);
  for(const x of [159,310])plank(x,220,11,14);
  line(225,85,206,66,ink,3);line(251,85,272,66,ink,3);
  panel(152,81,176,132,ink,6);panel(155,84,170,126,rim,5);
  panel(157,86,166,122,wood,4);panel(159,88,134,118,ink,7);
  panel(161,90,130,114,"#352a39",6);
  // 玻璃的階梯圓角、內緣和反光只畫在四周，中央留給掃碼圖案。
  for(let j=0;j<110;j++){
    const d=Math.min(j,109-j);
    const inset=[10,7,5,4,3,2,2,1,1,1][d]??0;
    const x=163+inset, w=126-inset*2;
    r(x,92+j,w,1,j<55?"#937a64":"#ceb892");
    if(d>=2)r(x+2,92+j,w-4,1,"#ead9af");
    if(d>=4)r(x+4,92+j,w-8,1,cream);
  }
  line(168,110,176,102,"#ffffff",2);
  line(169,116,173,112,"#fff",2);
  line(279,187,283,183,"#fff",2);
  panel(296,89,24,116,dark);panel(298,91,20,112,"#633134");
  for(const y of [107,131]){
    panel(299,y-9,18,18,ink,4);panel(300,y-8,16,15,"#b07046",4);
    panel(302,y-7,12,12,"#ebac5e",3);line(307,y,311,y-5,ink,2);
  }
  for(let y=150;y<192;y+=4)r(301,y,14,2,ink);
  bulb(308,197,"#80ffa2");
  // 標題牌、金邊與積雪
  for(const x of [167,309])plank(x,4,6,19);
  panel(138,18,204,51,ink,6);panel(140,19,200,47,gold,5);
  panel(142,21,196,43,wine,4);panel(145,24,190,36,"#a12935",3);
  for(const x of [149,329])for(let y=30;y<60;y+=12)bulb(x,y,light);
  for(let x=155;x<=325;x+=10){r(x,22,2,2,light);r(x,60,2,2,light);}
  for(const [x,w] of [[139,49],[180,25],[278,40],[311,30]]){
    panel(x,15,w,6,snow);panel(x+5,12,w-12,6,cream);
    r(x+6,19,3,5,snow);r(x+w-9,19,2,3,snow);
  }
  // 屋樑裝飾
  for(const [a,b,depth] of [[0,77,13],[77,140,16],[341,411,11],[411,480,10]]){
    for(let x=a;x<=b;x++){
      const y=3+Math.floor(depth*Math.sin((x-a)*Math.PI/(b-a)));
      r(x,y-3,1,6+rand(4),fir);r(x,y-3+rand(3),1,3,green);
      if((x-a)%11===5)bulb(x,y+6,[gold,"#ff6a5a","#8ce0cb"][rand(3)]);
    }
  }
  // 聖誕餅乾桌、禮物與地質鎚
  for(const x of [397,459])plank(x,238,9,20);
  plank(388,232,87,9);panel(429,228,36,5,snow);
  for(const [x,y] of [[433,224],[450,223],[442,220]]){
    panel(x,y,10,7,"#f3a74d");r(x+2,y+2,2,2,dark);r(x+6,y+4,2,1,dark);
  }
  gift(347,218,21,18,"#278576",gold);gift(365,227,25,18,red,cream);
  gift(353,207,14,11,wine,cream);gift(429,242,27,23,"#31657b",gold);
  gift(11,230,27,22,wine,cream);gift(33,238,20,18,green,gold);
  // 電視下方的加入提示
  if (lobby) {
    panel(167,224,146,23,ink,4);panel(169,226,142,19,"#173f40",3);
    star(179,235);star(301,235);
  }
}
