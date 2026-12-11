import { GROUPS, type GroupId } from "../../shared/config.ts";

export function groupInfo(id: GroupId) {
  return GROUPS.find((g) => g.id === id)!;
}

export const groupName = (id: GroupId) => groupInfo(id).name;
export const groupColor = (id: GroupId) => groupInfo(id).color;
