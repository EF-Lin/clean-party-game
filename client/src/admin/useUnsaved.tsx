import { useEffect } from "react";
import { useConfirm } from "./ConfirmDialog.tsx";

/** 比較編輯器現在的內容和打開時是否不同（空字串和沒填視為一樣） */
export function isDirty(a: object, b: object) {
  const norm = (o: object) =>
    JSON.stringify(
      Object.fromEntries(
        Object.entries(o)
          .filter(([, v]) => v !== undefined && v !== "")
          .sort(([x], [y]) => x.localeCompare(y)),
      ),
    );
  return norm(a) !== norm(b);
}

/**
 * 編輯器有未存檔的修改時：關分頁 / 重新整理會跳瀏覽器提醒，
 * 按「取消」會先問一次。回傳包好的取消函式。
 */
export function useUnsavedGuard(dirty: boolean, onCancel: () => void) {
  const confirm = useConfirm();
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  return async () => {
    if (
      !dirty ||
      (await confirm({
        title: "放棄這次的修改？",
        body: <p>剛剛填的內容還沒儲存，離開就會不見。</p>,
        ok: "放棄修改",
        cancel: "繼續編輯",
        danger: true,
      }))
    ) {
      onCancel();
    }
  };
}
