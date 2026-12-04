import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";

const MAX_HISTORY = 30;
const MAX_EVENTS = 60;

export function createEmptyState() {
  return {
    version: 1,
    status: "idle", // idle | running | done | error
    updatedAt: new Date().toISOString(),
    currentRun: null,
    history: [],
    stats: {
      totalRuns: 0,
      successRuns: 0,
      errorRuns: 0,
      totalTokens: 0,
      totalDurationMs: 0,
    },
  };
}

export class MonitorStateStore {
  constructor(dataDir) {
    this.dataDir = dataDir;
    this.statePath = path.join(dataDir, "monitor-state.json");
    mkdirSync(dataDir, { recursive: true });
    this.state = this.load();
  }

  load() {
    try {
      if (existsSync(this.statePath)) {
        const parsed = JSON.parse(readFileSync(this.statePath, "utf8"));
        if (parsed && typeof parsed === "object") {
          return { ...createEmptyState(), ...parsed };
        }
      }
    } catch {
      // ignore corrupted file
    }
    return createEmptyState();
  }

  save() {
    this.state.updatedAt = new Date().toISOString();
    const tmp = `${this.statePath}.${process.pid}.tmp`;
    try {
      writeFileSync(tmp, JSON.stringify(this.state, null, 2), "utf8");
      renameSync(tmp, this.statePath);
    } catch {
      try {
        writeFileSync(this.statePath, JSON.stringify(this.state, null, 2), "utf8");
      } catch {
        // ignore write failure
      }
    }
  }

  startRun({ id, task, cwd }) {
    const now = new Date().toISOString();
    this.state.status = "running";
    this.state.currentRun = {
      id,
      task,
      cwd,
      startedAt: now,
      updatedAt: now,
      phase: "starting",
      turn: 0,
      step: 0,
      sessionId: "",
      liveText: "",
      liveThinking: "",
      events: [{ time: now, kind: "dispatch", message: "猫猫已派单，正在唤醒大肥鱼..." }],
      usage: {
        inputTokens: 0,
        outputTokens: 0,
        cacheReadTokens: 0,
        totalTokens: 0,
      },
      error: "",
    };
    this.save();
  }

  pushEvent(kind, message, patch = {}) {
    if (!this.state.currentRun) return;
    const now = new Date().toISOString();
    Object.assign(this.state.currentRun, patch, { updatedAt: now });
    if (message) {
      this.state.currentRun.events.push({ time: now, kind, message });
      if (this.state.currentRun.events.length > MAX_EVENTS) {
        this.state.currentRun.events = this.state.currentRun.events.slice(-MAX_EVENTS);
      }
    }
    this.save();
  }

  finishRun({ ok, output = "", error = "", sessionId = "", usage = null }) {
    const run = this.state.currentRun;
    const now = new Date().toISOString();
    const durationMs = run ? Math.max(0, Date.now() - Date.parse(run.startedAt)) : 0;
    const finalUsage = usage || run?.usage || { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, totalTokens: 0 };

    const record = {
      id: run?.id || `run-${Date.now()}`,
      task: run?.task || "",
      cwd: run?.cwd || "",
      startedAt: run?.startedAt || now,
      finishedAt: now,
      durationMs,
      status: ok ? "done" : "error",
      sessionId: sessionId || run?.sessionId || "",
      outputPreview: String(output || "").slice(0, 300),
      fullOutput: String(output || "").slice(0, 8000),
      usage: finalUsage,
      error: String(error || "").slice(0, 2000),
    };

    if (run) {
      run.phase = ok ? "completed" : "error";
      run.updatedAt = now;
      run.sessionId = record.sessionId;
      run.liveText = record.fullOutput;
      run.usage = finalUsage;
      run.error = record.error;
      run.events.push({
        time: now,
        kind: ok ? "done" : "error",
        message: ok
          ? `大肥鱼交差啦！（耗时 ${(durationMs / 1000).toFixed(1)}s）`
          : `大肥鱼翻车了：${record.error.slice(0, 120)}`,
      });
    }

    this.state.status = ok ? "done" : "error";
    this.state.history.unshift(record);
    if (this.state.history.length > MAX_HISTORY) {
      this.state.history = this.state.history.slice(0, MAX_HISTORY);
    }

    this.state.stats.totalRuns += 1;
    if (ok) this.state.stats.successRuns += 1;
    else this.state.stats.errorRuns += 1;
    this.state.stats.totalTokens += Number(finalUsage.totalTokens || 0);
    this.state.stats.totalDurationMs += durationMs;

    this.save();
  }
}
