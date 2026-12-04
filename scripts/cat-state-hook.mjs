import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

const arg = (process.argv[2] || "idle").toLowerCase();
const isWorking = arg === "working" || arg === "tool";
const payload = JSON.stringify({
  status: isWorking ? "working" : "idle",
  phase: arg,
  updatedAt: new Date().toISOString(),
});

const candidates = new Set();
if (process.env.DEEPSEEK_HARNESS_DATA_DIR) {
  candidates.add(process.env.DEEPSEEK_HARNESS_DATA_DIR);
}
if (process.env.PLUGIN_DATA) {
  candidates.add(process.env.PLUGIN_DATA);
}
candidates.add(path.join(homedir(), ".gemini", "antigravity", "plugin_data", "antigravity-deepseek-harness"));
candidates.add(path.join(homedir(), ".gemini", "config", "plugin_data", "antigravity-deepseek-harness"));

for (const dir of candidates) {
  try {
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, "cat-state.json"), payload, "utf8");
  } catch {
    // non-fatal
  }
}

process.stdout.write("{}\n");
