import type { GroupId } from "../../../shared/config.ts";
import { PixelSprite } from "./PixelSprite.tsx";
import { portraits, type Character } from "./characterArt.ts";

export const groupMascots = {
  y1: "小水晶",
  y2: "小火山",
  y3: "小恐龍",
  y4: "雞爪骨頭標本",
  y5: "鸚鵡螺",
} satisfies Record<GroupId, Character>;

/** 組名已經在旁邊顯示，吉祥物只負責辨識與演出。 */
export function FieldMascot({group}: {group: GroupId}) {
  return <PixelSprite className="field-mascot" sprite={portraits[groupMascots[group]].explore} />;
}
