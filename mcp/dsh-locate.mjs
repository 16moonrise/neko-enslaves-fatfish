import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

const CLI_REL_PATH = path.join(
  "resources",
  "app.asar",
  "dsh",
  "node_modules",
  "@deepseek-ai",
  "dsh-desktop-host",
  "lib",
  "cli.js"
);

function extractExeFromLnk(lnkPath) {
  try {
    if (!existsSync(lnkPath)) return null;
    const buf = readFileSync(lnkPath);
    const ascii = buf.toString("latin1");
    const m1 = ascii.match(/[A-Za-z]:\\[^\x00\r\n"*?<>|]{2,220}DeepSeek Harness\.exe/i);
    if (m1 && existsSync(m1[0])) return m1[0];
    const utf16 = buf.toString("utf16le");
    const m2 = utf16.match(/[A-Za-z]:\\[^\x00\r\n"*?<>|]{2,220}DeepSeek Harness\.exe/i);
    if (m2 && existsSync(m2[0])) return m2[0];
  } catch {
    // ignore unreadable shortcut
  }
  return null;
}

export function loadPluginConfig(dataDir) {
  if (!dataDir) return {};
  try {
    const p = path.join(dataDir, "config.json");
    if (!existsSync(p)) return {};
    const raw = readFileSync(p, "utf8").replace(/^\uFEFF/, "");
    return JSON.parse(raw) || {};
  } catch {
    return {};
  }
}

export function locateDsh(dataDir) {
  const cfg = loadPluginConfig(dataDir);
  const envExe = process.env.DSH_EXE || cfg.dshExe || "";
  const envCli = process.env.DSH_CLI_JS || cfg.dshCliJs || "";

  if (envExe && existsSync(envExe)) {
    const cliJs = envCli || path.join(path.dirname(envExe), CLI_REL_PATH);
    return {
      found: true,
      mode: "electron-node",
      exePath: envExe,
      cliJsPath: cliJs,
      source: process.env.DSH_EXE ? "env:DSH_EXE" : "plugin-config",
    };
  }

  if (process.platform === "win32") {
    const home = homedir();
    const localAppData = process.env.LOCALAPPDATA || path.join(home, "AppData", "Local");
    const appData = process.env.APPDATA || path.join(home, "AppData", "Roaming");

    // 1. Check Desktop & Start Menu shortcuts (works regardless of install drive)
    const shortcuts = [
      path.join(home, "Desktop", "DeepSeek Harness.lnk"),
      path.join(home, "OneDrive", "Desktop", "DeepSeek Harness.lnk"),
      path.join(appData, "Microsoft", "Windows", "Start Menu", "Programs", "DeepSeek Harness.lnk"),
    ];
    for (const lnk of shortcuts) {
      const target = extractExeFromLnk(lnk);
      if (target) {
        return {
          found: true,
          mode: "electron-node",
          exePath: target,
          cliJsPath: path.join(path.dirname(target), CLI_REL_PATH),
          source: `shortcut:${path.basename(lnk)}`,
        };
      }
    }

    // 2. Check common Windows install locations
    const candidates = [
      path.join(localAppData, "Programs", "DeepSeek Harness", "DeepSeek Harness.exe"),
      path.join(localAppData, "DeepSeek Harness", "DeepSeek Harness.exe"),
      "C:\\Program Files\\DeepSeek Harness\\DeepSeek Harness.exe",
      "D:\\Program Files\\DeepSeek Harness\\DeepSeek Harness.exe",
    ];
    for (const exe of candidates) {
      if (existsSync(exe)) {
        return {
          found: true,
          mode: "electron-node",
          exePath: exe,
          cliJsPath: path.join(path.dirname(exe), CLI_REL_PATH),
          source: "auto-scan",
        };
      }
    }
  } else if (process.platform === "darwin") {
    const macExe = "/Applications/DeepSeek Harness.app/Contents/MacOS/DeepSeek Harness";
    if (existsSync(macExe)) {
      return {
        found: true,
        mode: "electron-node",
        exePath: macExe,
        cliJsPath: "/Applications/DeepSeek Harness.app/Contents/Resources/app.asar/dsh/node_modules/@deepseek-ai/dsh-desktop-host/lib/cli.js",
        source: "mac-applications",
      };
    }
  }

  // 3. Fallback: check PATH for `dsh` / `dsh.cmd`
  const pathDirs = (process.env.PATH || "").split(path.delimiter).filter(Boolean);
  const binNames = process.platform === "win32" ? ["dsh.cmd", "dsh.exe"] : ["dsh"];
  for (const dir of pathDirs) {
    for (const bin of binNames) {
      const full = path.join(dir, bin);
      if (existsSync(full)) {
        return {
          found: true,
          mode: "cli",
          exePath: full,
          cliJsPath: "",
          source: "PATH",
        };
      }
    }
  }

  return {
    found: false,
    mode: "none",
    exePath: "",
    cliJsPath: "",
    source: "not-found",
  };
}

export function resolveApiKey(dataDir) {
  if (process.env.DEEPSEEK_API_KEY) {
    return { configured: true, source: "env", value: process.env.DEEPSEEK_API_KEY };
  }
  const cfg = loadPluginConfig(dataDir);
  if (cfg.apiKey) {
    return { configured: true, source: "plugin-config", value: cfg.apiKey };
  }
  // Check global Antigravity mcp_config.json fallback if user already put it there
  try {
    const globalMcp = path.join(homedir(), ".gemini", "config", "mcp_config.json");
    if (existsSync(globalMcp)) {
      const parsed = JSON.parse(readFileSync(globalMcp, "utf8"));
      const k = parsed?.mcpServers?.["deepseek-harness"]?.env?.DEEPSEEK_API_KEY;
      if (k) return { configured: true, source: "global-mcp-config", value: k };
    }
  } catch {
    // ignore
  }
  const dshCreds = path.join(homedir(), ".dsh", ".credentials.yaml");
  if (existsSync(dshCreds)) {
    return { configured: false, dshCredentialsFileExists: true, source: "dsh-store-maybe", value: "" };
  }
  return { configured: false, dshCredentialsFileExists: false, source: "missing", value: "" };
}

export function resolveDefaultCwd(dataDir) {
  if (process.env.DSH_DEFAULT_CWD && existsSync(process.env.DSH_DEFAULT_CWD)) {
    return process.env.DSH_DEFAULT_CWD;
  }
  const cfg = loadPluginConfig(dataDir);
  if (cfg.defaultCwd && existsSync(cfg.defaultCwd)) {
    return cfg.defaultCwd;
  }
  return process.cwd();
}
