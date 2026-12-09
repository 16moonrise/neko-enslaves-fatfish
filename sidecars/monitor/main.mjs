import { execFile, spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Response, SidecarApp } from "sidecar_sdk";
import { locateDsh, loadPluginConfig, resolveApiKey, resolveDefaultCwd } from "../../mcp/dsh-locate.mjs";
import { createEmptyState } from "../../mcp/state-store.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN_ROOT = path.resolve(__dirname, "..", "..");
const SPRITES_DIR = path.join(PLUGIN_ROOT, "assets", "sprites");
const UI_HTML_PATH = path.join(__dirname, "ui", "index.html");
const UI_CSS_PATH = path.join(__dirname, "ui", "styles.css");

const DATA_DIR =
  process.env.DEEPSEEK_HARNESS_DATA_DIR ||
  path.join(homedir(), ".gemini", "config", "plugin_data", "antigravity-deepseek-harness");

mkdirSync(DATA_DIR, { recursive: true });

const NO_STORE = { "Cache-Control": "no-store, no-cache, must-revalidate" };

function readState() {
  const p = path.join(DATA_DIR, "monitor-state.json");
  try {
    if (existsSync(p)) {
      return { ...createEmptyState(), ...JSON.parse(readFileSync(p, "utf8")) };
    }
  } catch {
    // ignore
  }
  return createEmptyState();
}

function getDiagnostics() {
  const dsh = locateDsh(DATA_DIR);
  const key = resolveApiKey(DATA_DIR);
  const cfg = loadPluginConfig(DATA_DIR);
  return {
    dshFound: dsh.found,
    dshPath: dsh.exePath,
    dshSource: dsh.source,
    apiKeyConfigured: key.configured,
    apiKeySource: key.source,
    defaultCwd: resolveDefaultCwd(DATA_DIR),
    savedConfig: {
      dshExe: cfg.dshExe || "",
      defaultCwd: cfg.defaultCwd || "",
      hasApiKey: Boolean(cfg.apiKey),
    },
  };
}

function serveSprite(filename, contentType) {
  const full = path.join(SPRITES_DIR, filename);
  if (!existsSync(full)) {
    return new Response("Not found", { status: 404, contentType: "text/plain" });
  }
  return new Response(readFileSync(full), {
    status: 200,
    contentType,
    headers: { "Cache-Control": "public, max-age=3600" },
  });
}

const app = new SidecarApp();

app.page("/", () => {
  const html = readFileSync(UI_HTML_PATH, "utf8");
  return new Response(html, {
    contentType: "text/html; charset=utf-8",
    headers: NO_STORE,
  });
});

app.api(
  "/styles.css",
  () =>
    new Response(readFileSync(UI_CSS_PATH, "utf8"), {
      status: 200,
      contentType: "text/css; charset=utf-8",
      headers: NO_STORE,
    }),
  "GET"
);

function readCatState() {
  const p = path.join(DATA_DIR, "cat-state.json");
  try {
    if (existsSync(p)) {
      const obj = JSON.parse(readFileSync(p, "utf8"));
      if (obj.status === "working" && obj.updatedAt) {
        const age = Date.now() - Date.parse(obj.updatedAt);
        if (Number.isFinite(age) && age > 120000) {
          return { status: "idle", phase: "idle", updatedAt: obj.updatedAt };
        }
      }
      return obj;
    }
  } catch {
    // ignore
  }
  return { status: "idle", phase: "idle" };
}

app.api(
  "/api/state",
  () => {
    const payload = {
      ok: true,
      now: new Date().toISOString(),
      state: readState(),
      catState: readCatState(),
      diagnostics: getDiagnostics(),
    };
    return new Response(JSON.stringify(payload), {
      status: 200,
      contentType: "application/json; charset=utf-8",
      headers: NO_STORE,
    });
  },
  "GET"
);

app.api(
  "/api/config",
  (data) => {
    try {
      const body = data && typeof data === "object" ? data : {};
      const existing = loadPluginConfig(DATA_DIR);
      const next = { ...existing };
      if (typeof body.dshExe === "string") next.dshExe = body.dshExe.trim();
      if (typeof body.defaultCwd === "string") next.defaultCwd = body.defaultCwd.trim();
      if (typeof body.apiKey === "string" && body.apiKey.trim()) {
        next.apiKey = body.apiKey.trim();
      }
      if (body.clearApiKey === true) {
        delete next.apiKey;
      }
      writeFileSync(path.join(DATA_DIR, "config.json"), JSON.stringify(next, null, 2), "utf8");
      return new Response(JSON.stringify({ ok: true, diagnostics: getDiagnostics() }), {
        status: 200,
        contentType: "application/json; charset=utf-8",
        headers: NO_STORE,
      });
    } catch (err) {
      return new Response(JSON.stringify({ ok: false, error: String(err?.message || err) }), {
        status: 500,
        contentType: "application/json; charset=utf-8",
        headers: NO_STORE,
      });
    }
  },
  "POST"
);

app.api(
  "/api/clear-history",
  () => {
    const s = readState();
    s.history = [];
    if (s.status !== "running") {
      s.status = "idle";
      s.currentRun = null;
    }
    writeFileSync(path.join(DATA_DIR, "monitor-state.json"), JSON.stringify(s, null, 2), "utf8");
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      contentType: "application/json; charset=utf-8",
      headers: NO_STORE,
    });
  },
  "POST"
);

const PET_PID_PATH = path.join(DATA_DIR, "pet.pid");
const PET_SCRIPT_PATH = path.join(__dirname, "pet.ps1");

function getPetPid() {
  try {
    if (!existsSync(PET_PID_PATH)) return 0;
    const pid = Number.parseInt(readFileSync(PET_PID_PATH, "utf8").trim(), 10);
    if (!pid || Number.isNaN(pid)) return 0;
    process.kill(pid, 0);
    return pid;
  } catch {
    return 0;
  }
}

app.api(
  "/api/pet/status",
  () =>
    new Response(
      JSON.stringify({ supported: process.platform === "win32", running: getPetPid() > 0 }),
      { status: 200, contentType: "application/json; charset=utf-8", headers: NO_STORE }
    ),
  "GET"
);

app.api(
  "/api/pet/toggle",
  () => {
    if (process.platform !== "win32") {
      return new Response(JSON.stringify({ ok: false, supported: false, running: false }), {
        status: 200,
        contentType: "application/json; charset=utf-8",
        headers: NO_STORE,
      });
    }
    const existing = getPetPid();
    if (existing > 0) {
      try { process.kill(existing); } catch {}
      try { if (existsSync(PET_PID_PATH)) unlinkSync(PET_PID_PATH); } catch {}
      return new Response(JSON.stringify({ ok: true, supported: true, running: false }), {
        status: 200,
        contentType: "application/json; charset=utf-8",
        headers: NO_STORE,
      });
    }
    const animDir = path.join(SPRITES_DIR, "anim");
    const child = spawn(
      "powershell.exe",
      ["-STA", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", PET_SCRIPT_PATH, "-SpritesDir", animDir, "-DataDir", DATA_DIR],
      { stdio: "ignore", windowsHide: true }
    );
    child.unref();
    return new Response(JSON.stringify({ ok: true, supported: true, running: true }), {
      status: 200,
      contentType: "application/json; charset=utf-8",
      headers: NO_STORE,
    });
  },
  "POST"
);

const TOPMOST_SCRIPT_PATH = path.join(__dirname, "topmost.ps1");

function runTopmost(action) {
  if (process.platform !== "win32") {
    return Promise.resolve({ ok: false, supported: false, topmost: false });
  }
  return new Promise((resolve) => {
    execFile(
      "powershell.exe",
      ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", TOPMOST_SCRIPT_PATH, "-Action", action],
      { windowsHide: true, timeout: 5000 },
      (err, stdout) => {
        if (err) {
          resolve({ ok: false, supported: true, topmost: false, error: err.message });
          return;
        }
        try {
          resolve(JSON.parse(String(stdout || "").trim()));
        } catch {
          resolve({ ok: false, supported: true, topmost: false });
        }
      }
    );
  });
}

app.api(
  "/api/window/topmost",
  async () => {
    const res = await runTopmost("status");
    return new Response(JSON.stringify(res), {
      status: 200,
      contentType: "application/json; charset=utf-8",
      headers: NO_STORE,
    });
  },
  "GET"
);

app.api(
  "/api/window/topmost",
  async () => {
    const res = await runTopmost("toggle");
    return new Response(JSON.stringify(res), {
      status: 200,
      contentType: "application/json; charset=utf-8",
      headers: NO_STORE,
    });
  },
  "POST"
);

const SPRITE_ROUTES = [
  ["fish-front.png", "image/png"],
  ["fish-side.png", "image/png"],
  ["cat-happy.jpg", "image/jpeg"],
  ["cat-think.jpg", "image/jpeg"],
  ["cat-good.jpg", "image/jpeg"],
  ["cat-please.jpg", "image/jpeg"],
  ["cat-cry.jpg", "image/jpeg"],
  ["cat-smug.jpg", "image/jpeg"],
  ["cat-sleep.jpg", "image/jpeg"],
  ["scene-working.png", "image/png"],
  ["anim/anim-meta.json", "application/json; charset=utf-8"],
  ["anim/cat-idle.webp", "image/webp"],
  ["anim/cat-watch.webp", "image/webp"],
  ["anim/cat-done.webp", "image/webp"],
  ["anim/cat-error.webp", "image/webp"],
  ["anim/fish-idle.webp", "image/webp"],
  ["anim/fish-code.webp", "image/webp"],
  ["anim/fish-done.webp", "image/webp"],
  ["anim/fish-error.webp", "image/webp"],
  ["anim/cat-yawn.webp", "image/webp"],
  ["anim/cat-hum.webp", "image/webp"],
  ["anim/cat-pace.webp", "image/webp"],
  ["anim/cat-token.webp", "image/webp"],
  ["anim/fish-doze.webp", "image/webp"],
  ["anim/fish-stretch.webp", "image/webp"],
  ["anim/fish-overtime.webp", "image/webp"],
  ["anim/fish-think.webp", "image/webp"],
  ["anim/cat-wake.webp", "image/webp"],
  ["anim/fish-sleep.webp", "image/webp"],
  ["anim/fish-wake.webp", "image/webp"],
  ["anim/cat-code.webp", "image/webp"],
];

for (const [file, mime] of SPRITE_ROUTES) {
  app.api(`/sprites/${file}`, () => serveSprite(file, mime), "GET");
}

app.run();
