import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";

export interface ConfirmOptions {
  title: string;
  /** 說明這個動作會造成什麼結果 */
  body?: ReactNode;
  /** 確認按鈕上的字，例如「剔除」；預設「確定」 */
  ok?: string;
  /** 取消按鈕上的字；預設「取消」 */
  cancel?: string;
  /** 危險動作（紅色按鈕，預設焦點放在「取消」） */
  danger?: boolean;
}

type Ask = (opts: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<Ask | null>(null);

/** 取得「跳出確認對話框」的函式：`if (await confirm({...})) act(...)` */
export function useConfirm(): Ask {
  const ask = useContext(ConfirmContext);
  if (!ask) throw new Error("useConfirm 必須放在 <ConfirmProvider> 裡面");
  return ask;
}

/**
 * 管理畫面的確認對話框（取代瀏覽器內建的 confirm）。
 * 主持人一邊講話一邊操作，所以對話框寫清楚「按下去會怎樣」，危險動作預設停在「取消」。
 */
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [current, setCurrent] = useState<(ConfirmOptions & { resolve: (ok: boolean) => void }) | null>(null);

  const ask = useCallback<Ask>(
    (opts) =>
      new Promise<boolean>((resolve) => {
        setCurrent((old) => {
          old?.resolve(false); // 同時只開一個
          return { ...opts, resolve };
        });
      }),
    [],
  );

  const close = (ok: boolean) => {
    current?.resolve(ok);
    setCurrent(null);
  };

  return (
    <ConfirmContext.Provider value={ask}>
      {children}
      {current && <ConfirmModal opts={current} onClose={close} />}
    </ConfirmContext.Provider>
  );
}

function ConfirmModal({ opts, onClose }: { opts: ConfirmOptions; onClose: (ok: boolean) => void }) {
  return (
    <Modal onCancel={() => onClose(false)} labelledBy="confirm-title">
      <h3 id="confirm-title">{opts.title}</h3>
      {opts.body && <div className="modal-body">{opts.body}</div>}
      <div className="modal-actions">
        <button className="secondary" autoFocus={opts.danger} onClick={() => onClose(false)}>
          {opts.cancel ?? "取消"}
        </button>
        <button className={opts.danger ? "danger" : ""} autoFocus={!opts.danger} onClick={() => onClose(true)}>
          {opts.ok ?? "確定"}
        </button>
      </div>
    </Modal>
  );
}

/** 像素風的置中對話框（用原生 <dialog>：Esc 關閉、焦點鎖在裡面） */
export function Modal({
  children,
  onCancel,
  labelledBy,
}: {
  children: ReactNode;
  onCancel: () => void;
  labelledBy: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      className="modal"
      aria-labelledby={labelledBy}
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
      // 點對話框外面的暗色區域 = 取消（內容包在 .modal-inner 裡，點內容不會觸發）
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div className="panel modal-inner">{children}</div>
    </dialog>
  );
}
