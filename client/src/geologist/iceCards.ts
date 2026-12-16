import cards from "../content/iceCards.json";

/**
 * 冰封暫停時輪播的冰河地形卡（文字在 content/iceCards.json，改字只要改那個檔案）。
 * 每張卡的像素圖示寫在 components/freeze/FreezeOverlay.tsx 的 ICONS，用 id 對應。
 */
export interface IceCard {
  id: string;
  /** 名詞 */
  term: string;
  /** 一句解說（投影上一到兩行） */
  line: string;
}

export const ICE_CARDS: IceCard[] = cards;
