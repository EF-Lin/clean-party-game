/**
 * 酒精知識王的主題（回合）。伺服器排出題順序、管理畫面顯示題庫都用這裡的規則，兩邊才會一致。
 *
 * - 每題的 topic 選填；沒填的歸在「未分類」（程式裡是空字串）。
 * - 主題順序由主持人在管理畫面排；沒排過的主題依題庫中第一次出現的順序接在後面。
 */

/** 未分類的主題鍵 */
export const UNTITLED_TOPIC = "";

/** 顯示用的主題名稱 */
export const topicLabel = (topic: string) => topic || "未分類";

/** 主題名稱最長幾個字 */
export const TOPIC_MAX_LENGTH = 20;

/** 實際的主題順序：主持人排過的在前（只留題庫裡還有的），其餘依題庫第一次出現的順序 */
export function topicOrder(bank: readonly { topic?: string }[], stored: readonly string[]): string[] {
  const present: string[] = [];
  for (const q of bank) {
    const t = q.topic ?? UNTITLED_TOPIC;
    if (!present.includes(t)) present.push(t);
  }
  const order = stored.filter((t, i) => present.includes(t) && stored.indexOf(t) === i);
  return [...order, ...present.filter((t) => !order.includes(t))];
}

/** 依主題順序重排題目（同一主題內保持原本的先後） */
export function sortByTopic(ids: readonly string[], topicOf: (id: string) => string, order: readonly string[]): string[] {
  const rank = (id: string) => {
    const i = order.indexOf(topicOf(id));
    return i < 0 ? order.length : i;
  };
  return ids
    .map((id, i) => ({ id, i, r: rank(id) }))
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .map((x) => x.id);
}
