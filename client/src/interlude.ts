import type { CommonView } from "../../shared/types.ts";

/**
 * 插播時畫面要顯示的樣子：把狀態改成插播的那一段（大廳、中場、片尾某一段），
 * 投影和手機就照原本畫那一段的方式畫，音樂、老胡、轉場也跟著換。
 * 底下真正的進度不變，主持人按「返回遊戲」後回到原本那一步。
 * 中場之後下一個階段的大廳也在這裡換成大廳畫面（伺服器上仍是 break 階段）。
 */
export function withInterlude<V extends CommonView>(view: V): V {
  switch (view.interlude) {
    case null:
      return view.stageLobby ? { ...view, phase: "lobby" } : view;
    case "lobby":
    case "break":
      // 營地固定是地質風格；大廳跟著目前的階段
      return { ...view, stage: view.interlude === "break" ? "explore" : view.stage, phase: view.interlude, qIndex: -1, draws: [], reveal: null, quiz: null, deadline: null, finale: null };
    default:
      // 片尾的某一段：名次全部揭曉，固定是地質風格
      return {
        ...view,
        stage: "explore",
        phase: "final",
        finalKind: "overall",
        finalScene: view.interlude,
        finalRevealed: view.standings.length,
        draws: [],
        reveal: null,
        quiz: null,
        deadline: null,
      };
  }
}
