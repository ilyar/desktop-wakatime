import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { promisify } from "node:util";
import vm from "node:vm";
import ts from "typescript";

// Exercise the real TypeScript modules without loading Electron or a native addon
function loadModule(file, imports, globals = {}) {
  const source = fs.readFileSync(
    new URL(`../${file}`, import.meta.url),
    "utf8",
  );
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      esModuleInterop: true,
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
    },
  });
  const exports = {};
  vm.runInNewContext(outputText, {
    exports,
    require(name) {
      assert.ok(name in imports, `Unexpected import: ${name}`);
      return imports[name];
    },
    ...globals,
  });
  return exports;
}

const logging = {
  Logging: { instance: () => ({ log() {} }) },
  LogLevel: { WARN: 2 },
};

function setupFixture({
  available = false,
  installed = false,
  accept = true,
  enable = false,
  install = true,
  desktop = "ubuntu:GNOME",
  session = "wayland",
  platform = "linux",
} = {}) {
  const calls = [];
  const api = loadModule(
    "electron/helpers/wayland.ts",
    {
      "node:child_process": {
        execFile: (_command, _args, _options, callback) => {
          callback(
            desktop === "KDE" ? new Error("GNOME Shell unavailable") : null,
            "46.0",
            "",
          );
        },
      },
      "node:util": { promisify },
      "node:fs": { existsSync: () => installed },
      "node:os": { homedir: () => "/home/test" },
      "node:path": { join: (...parts) => parts.join("/") },
      "@miniben90/x-win": {
        activeWindowAsync: async () => {
          calls.push("probe");
          if (!available) throw new Error("Missing D-Bus object");
          return {};
        },
        installExtension: () => {
          calls.push("install");
          return install;
        },
        enableExtension: () => {
          calls.push("enable");
          available = enable;
          return enable;
        },
      },
      electron: {
        dialog: {
          showMessageBox: async (options) => {
            calls.push(options);
            return { response: accept ? 0 : 1 };
          },
        },
      },
      "../utils/logging": logging,
    },
    {
      process: {
        platform,
        env: { XDG_SESSION_TYPE: session, XDG_CURRENT_DESKTOP: desktop },
      },
    },
  );
  return { calls, run: api.setupWaylandTracking };
}

for (const options of [
  { session: "x11" },
  { platform: "win32" },
  { platform: "darwin" },
]) {
  test(`Leave native tracking unchanged on ${JSON.stringify(options)}`, async () => {
    const fixture = setupFixture(options);
    assert.equal(await fixture.run(), true);
    assert.equal(fixture.calls.length, 0);
  });
}

test("A working GNOME extension needs no setup", async () => {
  const fixture = setupFixture({ available: true });
  assert.equal(await fixture.run(), true);
  assert.deepEqual(fixture.calls, ["probe"]);
});

test("Declining setup pauses tracking without installing or enabling anything", async () => {
  const fixture = setupFixture({ accept: false });
  assert.equal(await fixture.run(), false);
  assert.equal(
    fixture.calls.filter((call) => typeof call === "string").join(),
    "probe",
  );
});

test("A new extension is installed once and explains the required session restart", async () => {
  const fixture = setupFixture();
  assert.equal(await fixture.run(), false);
  assert.deepEqual(
    fixture.calls.filter((call) => typeof call === "string"),
    ["probe", "install", "enable"],
  );
  assert.match(fixture.calls.at(-1).detail, /Log out and log back in/);
});

test("An existing extension is enabled without overwriting its files", async () => {
  const fixture = setupFixture({ installed: true, enable: true });
  assert.equal(await fixture.run(), true);
  assert.deepEqual(
    fixture.calls.filter((call) => typeof call === "string"),
    ["probe", "enable", "probe"],
  );
});

test("Installation failure leaves tracking paused", async () => {
  const fixture = setupFixture({ install: false });
  assert.equal(await fixture.run(), false);
  assert.ok(!fixture.calls.includes("enable"));
});

test("Other Wayland compositors do not invoke GNOME native calls", async () => {
  const fixture = setupFixture({ desktop: "KDE" });
  assert.equal(await fixture.run(), false);
  assert.equal(
    fixture.calls.filter((call) => typeof call === "string").length,
    0,
  );
});

test("Window listing handles rejected native calls and remains usable after recovery", async () => {
  let available = false;
  const messages = [];
  const api = loadModule("electron/helpers/window-tracking.ts", {
    "@miniben90/x-win": {
      openWindowsAsync: async () => {
        if (!available) throw new Error("Missing D-Bus object");
        return [{ id: 1 }];
      },
    },
    "../utils/logging": {
      ...logging,
      Logging: {
        instance: () => ({ log: (message) => messages.push(message) }),
      },
    },
  });
  assert.equal((await api.getOpenWindows()).length, 0);
  assert.equal((await api.getOpenWindows()).length, 0);
  assert.equal(messages.length, 1);
  available = true;
  assert.equal((await api.getOpenWindows())[0].id, 1);
});

test("The error-first subscription recovers and stop is idempotent", () => {
  let callback;
  let unsubscribed = 0;
  let cleared = 0;
  let errors = 0;
  let heartbeats = 0;
  const window = { info: { processId: 1, path: "/app", name: "App" } };
  const { Watcher } = loadModule(
    "electron/watchers/watcher.ts",
    {
      "@miniben90/x-win": {
        activeWindow: () => window,
        subscribeActiveWindow: (cb) => {
          callback = cb;
          return 0;
        },
        unsubscribeActiveWindow: () => {
          unsubscribed++;
        },
      },
      electron: { powerMonitor: { getSystemIdleState: () => "active" } },
      "../helpers/apps-manager": {
        AppsManager: { instance: () => ({ getApp: () => ({}) }) },
      },
      "../helpers/monitored-app": {
        MonitoredApp: { heartbeatData: () => ({ entity: "App" }) },
      },
      "../helpers/monitoring-manager": {
        MonitoringManager: { isMonitored: () => true },
      },
      "../helpers/window-tracking": {
        reportTrackingError: () => {
          errors++;
        },
        resetTrackingError() {},
      },
      "../utils/logging": logging,
    },
    {
      setInterval: () => 1,
      clearInterval: () => {
        cleared++;
      },
    },
  );
  const watcher = new Watcher({
    sendHeartbeat: () => {
      heartbeats++;
    },
  });
  watcher.start();
  callback(new Error("Missing extension"), undefined);
  callback(null, undefined);
  assert.equal(errors, 1);
  assert.equal(heartbeats, 0);
  callback(null, window);
  assert.equal(heartbeats, 1);
  watcher.stop();
  watcher.stop();
  assert.equal(unsubscribed, 1);
  assert.equal(cleared, 1);
});

test("Detect GNOME even when Electron sets the desktop name to Unity", async () => {
  const fixture = setupFixture({ desktop: "Unity", available: true });
  assert.equal(await fixture.run(), true);
});
