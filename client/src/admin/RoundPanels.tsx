/**
 * 管理畫面：本題（正解地圖、黑板模式輸入）、本題抽籤結果（重抽）、已出過的題目、進階操作。
 */
import { useState } from "react";
import { GROUPS } from "../../../shared/config.ts";
import type { AdminView, TunnelStatus } from "../../../shared/types.ts";
import { joinUrl } from "../connection.ts";
import { useConfirm } from "./ConfirmDialog.tsx";
import { FloorMap } from "../components/FloorMap.tsx";
import type { Act } from "./AdminApp.tsx";

/** Cloudflare tunnel 的狀態說明（沒有自動開 tunnel 時不顯示） */
export const TUNNEL_TEXT: Record<TunnelStatus, string | null> = {
  off: null,
  starting: "Cloudflare tunnel 啟動中…網址出來前，QR code 先用區域網路 IP（只有同一個 Wi-Fi 連得到）",
  checking: "Cloudflare tunnel 已註冊，正在確認網址連得上；確認前 QR code 先用區域網路 IP（只有同一個 Wi-Fi 連得到）",
  unreachable:
    "Cloudflare 給的網址還連不上，QR code 先用區域網路 IP（只有同一個 Wi-Fi 連得到）。系統會繼續重試，連上後自動換成對外網址；網址寫在終端機，可以用手機的 4G 試開",
  up: "Cloudflare tunnel 已連上，Wi-Fi 和 4G 都連得到",
  down: "Cloudflare tunnel 斷了，正在自動重開；重開後網址會換，已經進來的玩家要重新掃 QR code",
  missing: "這台電腦沒裝 cloudflared，只有同一個 Wi-Fi 的手機連得到（安裝：winget install --id Cloudflare.cloudflared）",
};

// ───────── 本題（只有主持人看得到正解） ─────────

export function QuestionPanel({ view, act }: { view: AdminView; act: Act }) {
  const confirm = useConfirm();
  const q = view.question;
  if (!q) return null;
  return (
    <section className="panel">
      <h3>本題（只有你看得到正解）</h3>
      <div className="row start">
        <img className="thumb" src={`/images/${encodeURIComponent(q.image)}`} alt="" />
        <div>
          <p>
            <strong>{q.answerName}</strong>（{q.floor}）
          </p>
          {q.note && <p className="hint">{q.note}</p>}
          {q.explanationImage && (
            <p className="hint">有解說圖片：各組分數揭曉後，按「顯示解說圖片」放到投影</p>
          )}
        </div>
      </div>
      {/* 地圖很佔空間，預設摺起來；要對答案時再打開 */}
      <details className="answer-map">
        <summary>看正解位置（{q.floor} 地圖）</summary>
        <FloorMap floor={q.floor} markers={[{ x: q.x, y: q.y, color: "var(--color-signal)", kind: "star" }]} />
      </details>
      <button
        className="secondary"
        onClick={async () => {
          const ok = await confirm({
            title: `跳過第 ${view.qIndex + 1} 題？`,
            body: (
              <p>
                「{q.answerName}」這題作廢、不計分，投影直接進入
                {view.qIndex + 1 < view.qTotal ? "下一題" : "總結算"}。之後可以在「已出過的題目」恢復分數。
              </p>
            ),
            ok: "跳過本題",
            danger: true,
          });
          if (ok) act("skip");
        }}
      >
        跳過本題（不計分）
      </button>
    </section>
  );
}

// ───────── 本題抽籤結果（重抽） ─────────

export function DrawPanel({ view, act }: { view: AdminView; act: Act }) {
  const confirm = useConfirm();
  const board = view.mode === "board";
  return (
    <section className="panel">
      <h3>本題抽籤結果</h3>
      <table>
        <tbody>
          {GROUPS.map((g) => {
            const d = view.draws.find((x) => x.group === g.id);
            const canRedraw = d && d.candidates.length > 0 && (!board || view.phase === "draw");
            return (
              <tr key={g.id}>
                <td style={{ color: g.color }}>{g.name}</td>
                <td>{d ? (d.winnerName ?? (board ? "（沒有組員）" : "（無人作答）")) : "—"}</td>
                {/* 抽人一律在揭曉前，這時還沒有公開分數，不顯示 */}
                <td>{d && view.phase !== "draw" ? d.score.toLocaleString() : ""}</td>
                <td>
                  {canRedraw && (
                    <button
                      className="secondary small"
                      onClick={async () => {
                        const ok = await confirm({
                          title: `重抽 ${g.name}？`,
                          body: (
                            <p>
                              {board
                                ? `${d.winnerName} 不在現場時使用。投影重新播放抽籤動畫，盡量不抽到同一人。`
                                : `投影重新播放抽籤動畫，盡量不抽到同一人；${g.name}這題的分數改成新抽到的人的分數。`}
                            </p>
                          ),
                          ok: "重抽",
                        });
                        if (ok) act("redraw", { group: g.id });
                      }}
                    >
                      重抽
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

// ───────── 已出過的題目 ─────────

function PlayedTable({ view, act }: { view: AdminView; act: Act }) {
  const confirm = useConfirm();
  if (view.played.length === 0) return <p className="hint">還沒有出過題目。</p>;
  return (
    <>
      <table>
        <tbody>
          {view.played.map((p) => (
            <tr key={p.key} className={p.voided ? "dim" : ""}>
              <td>
                {p.stage === "quiz" ? "知識王" : "探勘"}第 {p.qIndex + 1} 題
              </td>
              <td>{p.answerName}</td>
              <td>{p.voided ? "已作廢" : ""}</td>
              <td>
                <button
                  className="secondary small"
                  onClick={async () => {
                    const ok = await confirm(
                      p.voided
                        ? { title: `恢復第 ${p.qIndex + 1} 題的分數？`, body: <p>這題各組的分數重新算進總分。</p>, ok: "恢復" }
                        : {
                            title: `作廢第 ${p.qIndex + 1} 題？`,
                            body: <p>「{p.answerName}」各組的分數全部不計，之後可以再恢復。</p>,
                            ok: "作廢",
                            danger: true,
                          },
                    );
                    if (ok) act("toggleVoid", { qIndex: p.key });
                  }}
                >
                  {p.voided ? "恢復" : "作廢"}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

// ───────── 進階：不常用或危險的操作（預設摺起來） ─────────

/** 片尾 Star 停幾秒後回到排行榜；輸入完（離開欄位或按 Enter）才送出 */
function StarSeconds({ view, act }: { view: AdminView; act: Act }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const sec = Number(draft);
    if (draft !== "" && Number.isInteger(sec) && sec !== view.starSeconds) act("setStarSeconds", { sec });
    setDraft(null);
  };
  return (
    <>
      <label className="check">
        專案 QR code（Star）停
        <input
          type="number"
          min={0}
          max={600}
          className="narrow"
          value={draft ?? view.starSeconds}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => e.key === "Enter" && commit()}
        />
        秒後回到排行榜
      </label>
      <p className="hint">投影和手機一起切回；填 0 就一直停著。正在播 Star 時修改，會從現在重新計時。</p>
    </>
  );
}

export function AdvancedPanel({ view, act }: { view: AdminView; act: Act }) {
  const confirm = useConfirm();
  const voided = view.played.filter((p) => p.voided).length;
  return (
    <details className="panel advanced">
      <summary>
        <h3>進階</h3>
        <span className="hint">
          已出過的題目（{view.played.length} 題{voided > 0 ? `，作廢 ${voided} 題` : ""}）、玩家網址、片尾、新遊戲
        </span>
      </summary>
      <h4>已出過的題目</h4>
      <PlayedTable view={view} act={act} />
      <h4>玩家網址</h4>
      <p className="hint">{joinUrl(view.join)}</p>
      {TUNNEL_TEXT[view.join.tunnel] && <p className="hint">{TUNNEL_TEXT[view.join.tunnel]}</p>}
      <h4>片尾</h4>
      <StarSeconds view={view} act={act} />
      <h4>新遊戲</h4>
      <button
        className="danger"
        onClick={async () => {
          const ok = await confirm({
            title: "開新遊戲？",
            body: (
              <>
                <p>所有分數、進度、抽籤結果都會歸零，投影回到大廳。這個動作不能復原。</p>
                <p className="hint">名單、手機綁定和題庫會保留。</p>
              </>
            ),
            ok: "歸零，開新遊戲",
            danger: true,
          });
          if (ok) act("reset");
        }}
      >
        新遊戲（分數歸零）
      </button>
    </details>
  );
}
