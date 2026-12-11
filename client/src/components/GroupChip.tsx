import type { ReactNode } from "react";
import type { GroupId } from "../../../shared/config.ts";
import { groupColor, groupName } from "../groups.ts";

/**
 * 組別標示：組別色的像素小方塊 + 組名。各畫面要標示組別時都用這個，長相才會一致。
 * 樣式在 theme/components.css 的「組別色塊」段落。
 *
 * - group：組別 id（顏色、組名都從 shared/config.ts 來）
 * - children：要顯示的文字，預設是組名（例如可以改成玩家名字）
 * - variant="text"：不畫方塊，直接把文字染成組別色
 */
export function GroupChip({
  group,
  children,
  variant = "swatch",
}: {
  group: GroupId;
  children?: ReactNode;
  variant?: "swatch" | "text";
}) {
  return (
    <span
      className={`group-chip ${variant === "text" ? "text" : ""}`}
      style={{ "--g": groupColor(group) } as React.CSSProperties}
    >
      {variant === "swatch" && <span className="group-chip-swatch" aria-hidden="true" />}
      <span>{children ?? groupName(group)}</span>
    </span>
  );
}
