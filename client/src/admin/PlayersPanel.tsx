import { useEffect, useState } from "react";
import { GROUPS, type GroupId } from "../../../shared/config.ts";
import type { AdminPlayerRow, AdminView } from "../../../shared/types.ts";
import { groupColor, groupName } from "../groups.ts";
import type { Act } from "./AdminApp.tsx";
import { useConfirm } from "./ConfirmDialog.tsx";

type Filter = "all" | "online" | "offline" | "unjoined" | "unanswered" | "kicked";
const FILTERS: { id: Filter; label: string; test: (p: AdminPlayerRow) => boolean }[] = [
  { id: "all", label: "全部", test: (p) => !p.kicked },
  { id: "online", label: "在線", test: (p) => !p.kicked && p.online },
  { id: "offline", label: "離線", test: (p) => !p.kicked && p.bound && !p.online },
  { id: "unjoined", label: "未加入", test: (p) => !p.kicked && !p.bound },
  { id: "unanswered", label: "本題未答", test: (p) => !p.kicked && p.bound && !p.answered },
  { id: "kicked", label: "已剔除", test: (p) => p.kicked },
];

type Sort = "default" | "group" | "status" | "name";
const SORTS: { id: Sort; label: string }[] = [
  { id: "default", label: "名單順序" },
  { id: "group", label: "依組別" },
  { id: "status", label: "離線的排前面" },
  { id: "name", label: "依姓名" },
];
const groupOrder = (id: GroupId) => GROUPS.findIndex((g) => g.id === id);
/** 排序用：離線 → 未加入 → 在線 → 已剔除，找「誰還沒連上」最快 */
const statusOrder = (p: AdminPlayerRow) => (p.kicked ? 3 : !p.bound ? 1 : p.online ? 2 : 0);
const byName = (a: AdminPlayerRow, b: AdminPlayerRow) => a.name.localeCompare(b.name, "zh-Hant-TW");

function sortPlayers(list: AdminPlayerRow[], sort: Sort) {
  if (sort === "default") return list;
  const out = [...list];
  if (sort === "name") out.sort(byName);
  if (sort === "group") out.sort((a, b) => groupOrder(a.group) - groupOrder(b.group) || byName(a, b));
  if (sort === "status") out.sort((a, b) => statusOrder(a) - statusOrder(b) || groupOrder(a.group) - groupOrder(b.group));
  return out;
}

/** 剛做完、還能復原的操作（改組、剔除） */
export type Undo = { text: string; run: () => Promise<boolean>; key: number };

/** 玩家管理：搜尋、篩選、剔除 / 加回、解除綁定、改組、現場新增 */
export function PlayersPanel({ view, act, clockOffset }: { view: AdminView; act: Act; clockOffset: number }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [newGroup, setNewGroup] = useState<GroupId>(GROUPS[0].id);
  const [group, setGroup] = useState<GroupId | "all">("all");
  const [sort, setSort] = useState<Sort>("default");
  const [undo, setUndo] = useState<Undo | null>(null);
  const offerUndo = (text: string, run: () => Promise<boolean>) => setUndo({ text, run, key: Date.now() });

  // 「本題未答」只有一般模式出題後才有意義
  const showUnanswered = view.phase !== "lobby" && view.phase !== "final" && view.mode === "phone";
  const filters = FILTERS.filter((x) => x.id !== "unanswered" || showUnanswered);
  const active = filters.some((x) => x.id === filter) ? filter : "all";
  const f = FILTERS.find((x) => x.id === active)!;
  // 展開中的那一列就算狀態變了（例如剛好重新連線）也保留，不然按鈕會在手指下面消失
  const inGroup = (p: AdminPlayerRow) => group === "all" || p.group === group;
  const list = sortPlayers(
    view.players.filter(
      (p) => p.id === open || (f.test(p) && inGroup(p) && (!query || p.name.includes(query.trim()))),
    ),
    sort,
  );
  const onlineCount = view.players.filter((p) => p.online && !p.kicked).length;
  const now = Date.now() + clockOffset;

  return (
    <section className="panel">
      <h3>
        玩家（在線 {onlineCount} / {view.players.filter((p) => !p.kicked).length}）
      </h3>
      {view.rosterSkipped.length > 0 && (
        <details className="roster-skipped">
          <summary>報名名單有 {view.rosterSkipped.length} 人沒有匯入（屆次對應不到組別）</summary>
          <ul>
            {view.rosterSkipped.map((r) => (
              <li key={r.row}>
                第 {r.row} 列 {r.name}：屆次「{r.year || "空白"}」
              </li>
            ))}
          </ul>
          <p className="hint">他們要玩的話，用下面的「現場新增玩家」加入並指定組別。</p>
        </details>
      )}
      <div className="row player-tools">
        <input type="search" placeholder="搜尋名字" value={query} onChange={(e) => setQuery(e.target.value)} />
        <select aria-label="只看哪一組" value={group} onChange={(e) => setGroup(e.target.value as GroupId | "all")}>
          <option value="all">所有組</option>
          {GROUPS.map((g) => (
            <option key={g.id} value={g.id}>
              只看{g.name}
            </option>
          ))}
        </select>
        <select aria-label="排序" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
          {SORTS.map((x) => (
            <option key={x.id} value={x.id}>
              {x.label}
            </option>
          ))}
        </select>
      </div>
      <div className="tabs">
        {filters.map((x) => (
          <button key={x.id} className={active === x.id ? "active" : ""} onClick={() => setFilter(x.id)}>
            {x.label}（{view.players.filter((p) => x.test(p) && inGroup(p)).length}）
          </button>
        ))}
      </div>
      <p className="hint">點一下玩家可以剔除、解除綁定、改組</p>
      {/* 筆電時名單在框內捲動，新增玩家的欄位一直看得到 */}
      <div className="player-list">
        <table>
          <tbody>
            {list.map((p) => (
              <PlayerRow
                key={p.id}
                p={p}
                now={now}
                open={open === p.id}
                onToggle={() => setOpen(open === p.id ? null : p.id)}
                act={act}
                offerUndo={offerUndo}
              />
            ))}
            {list.length === 0 && (
              <tr>
                <td className="hint">沒有符合的玩家</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <form
        className="row add-player"
        onSubmit={(e) => {
          e.preventDefault();
          if (!newName.trim()) return;
          act("addPlayer", { name: newName, group: newGroup }).then((ok) => ok && setNewName(""));
        }}
      >
        <input placeholder="現場新增玩家姓名" value={newName} onChange={(e) => setNewName(e.target.value)} />
        <select value={newGroup} onChange={(e) => setNewGroup(e.target.value as GroupId)}>
          {GROUPS.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>
        <button type="submit">新增</button>
      </form>
      {undo && <UndoToast undo={undo} onClose={() => setUndo(null)} />}
    </section>
  );
}

function PlayerStatus({ p, now }: { p: AdminPlayerRow; now: number }) {
  if (p.kicked) return <span className="status-kicked">已剔除</span>;
  if (!p.bound) return <span>未加入</span>;
  if (p.online) return <span className="status-online">在線</span>;
  if (p.lastSeen === null) return <span className="status-offline">離線</span>;
  const min = Math.floor((now - p.lastSeen) / 60000);
  return <span className="status-offline">{min < 1 ? "剛離線" : `離線 ${min} 分`}</span>;
}

function PlayerRow({
  p,
  now,
  open,
  onToggle,
  act,
  offerUndo,
}: {
  p: AdminPlayerRow;
  now: number;
  open: boolean;
  onToggle: () => void;
  act: Act;
  offerUndo: (text: string, run: () => Promise<boolean>) => void;
}) {
  const confirm = useConfirm();
  return (
    <>
      <tr className={`clickable ${p.bound || p.kicked ? "" : "dim"}`} onClick={onToggle}>
        <td>
          {p.name}
          {p.walkIn && <small>（現場）</small>}
        </td>
        <td style={{ color: groupColor(p.group) }}>{groupName(p.group)}</td>
        <td>
          <PlayerStatus p={p} now={now} />
        </td>
        <td>{p.answered ? "已答" : ""}</td>
      </tr>
      {open && (
        <tr className="player-actions">
          <td colSpan={4}>
            <div className="row start">
              {p.kicked ? (
                <button onClick={() => act("unkick", { playerId: p.id })}>加回</button>
              ) : (
                <button
                  className="danger"
                  onClick={async () => {
                    const ok = await confirm({
                      title: `剔除 ${p.name}？`,
                      body: (
                        <>
                          <p>
                            {p.bound
                              ? "這位玩家的手機會顯示「你已被主持人移出遊戲」，不能再選任何名字（重新整理也一樣）。"
                              : "這個名字會被鎖定，沒有人能選。"}
                          </p>
                          <p>剔除後不能作答、不會被抽中。之後按「加回」，{p.bound ? "原本的手機會自動恢復身分" : "就能再選這個名字"}。</p>
                        </>
                      ),
                      ok: "剔除",
                      danger: true,
                    });
                    if (ok && (await act("kick", { playerId: p.id }))) {
                      offerUndo(`已剔除 ${p.name}`, () => act("unkick", { playerId: p.id }));
                    }
                  }}
                >
                  剔除
                </button>
              )}
              {p.bound && !p.kicked && (
                <button
                  className="secondary"
                  onClick={async () => {
                    const ok = await confirm({
                      title: `解除 ${p.name} 的手機綁定？`,
                      body: (
                        <p>
                          原本的手機會顯示「主持人已解除綁定，請重新選名字」。之後可以用任何一支手機重新選「{p.name}」。
                        </p>
                      ),
                      ok: "解除綁定",
                      danger: true,
                    });
                    if (ok) act("unbind", { playerId: p.id });
                  }}
                >
                  解除綁定
                </button>
              )}
              <select
                aria-label="改組"
                value={p.group}
                onChange={async (e) => {
                  const from = p.group;
                  const to = e.target.value as GroupId;
                  if (await act("setGroup", { playerId: p.id, group: to })) {
                    offerUndo(`已把 ${p.name} 改到 ${groupName(to)}`, () =>
                      act("setGroup", { playerId: p.id, group: from }),
                    );
                  }
                }}
              >
                {GROUPS.map((g) => (
                  <option key={g.id} value={g.id}>
                    改到 {g.name}
                  </option>
                ))}
              </select>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

/** 改組、剔除後在畫面下方出現 8 秒，可以按「復原」 */
function UndoToast({ undo, onClose }: { undo: Undo; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const t = setTimeout(onClose, 8000);
    return () => clearTimeout(t);
    // 只看 key：每次新的操作重新計時（onClose 每次重繪都是新函式，不能放進來）
  }, [undo.key]);
  return (
    <div className="admin-toast undo-toast" role="status">
      <span>{undo.text}</span>
      <button
        className="small secondary"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          await undo.run();
          onClose();
        }}
      >
        復原
      </button>
    </div>
  );
}
