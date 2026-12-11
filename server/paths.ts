import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

export const ROOT = path.resolve(here, "..");
/** 本機資料（不 commit）：roster.csv、questions.json、images/、state.json */
export const DATA_DIR = path.join(ROOT, "data");
export const CLIENT_DIST = path.join(ROOT, "dist", "client");
