import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import {
  activeWindowAsync,
  enableExtension,
  installExtension,
} from "@miniben90/x-win";
import { dialog } from "electron";

import { Logging, LogLevel } from "../utils/logging";

const extensionId = "x-win@miniben90.org";
const execFileAsync = promisify(execFile);

export async function setupWaylandTracking(): Promise<boolean> {
  if (
    process.platform !== "linux" ||
    (!process.env.WAYLAND_DISPLAY && process.env.XDG_SESSION_TYPE !== "wayland")
  ) {
    return true;
  }

  try {
    // Electron can replace XDG_CURRENT_DESKTOP with Unity before main runs
    // Ask the running shell instead of relying on the desktop environment name
    await execFileAsync(
      "gdbus",
      [
        "call",
        "--session",
        "--dest",
        "org.gnome.Shell",
        "--object-path",
        "/org/gnome/Shell",
        "--method",
        "org.freedesktop.DBus.Properties.Get",
        "org.gnome.Shell",
        "ShellVersion",
      ],
      { timeout: 5000 },
    );
  } catch {
    await dialog.showMessageBox({
      type: "warning",
      message: "Window tracking is unavailable in this Wayland session",
      detail:
        "WakaTime supports GNOME Wayland with the x-win extension, or an X11 session",
    });
    return false;
  }

  try {
    await activeWindowAsync();
    return true;
  } catch {
    // Missing or disabled extensions are recoverable with x-win 3.x
  }

  const installed = fs.existsSync(
    path.join(
      os.homedir(),
      ".local/share/gnome-shell/extensions",
      extensionId,
      "metadata.json",
    ),
  );
  const { response } = await dialog.showMessageBox({
    type: "warning",
    message: "GNOME window tracking needs the x-win extension",
    detail:
      "The extension lets WakaTime read the active application and window title to track your activity. If you choose Later, restart WakaTime when you are ready to set it up",
    buttons: [installed ? "Enable extension" : "Install extension", "Later"],
    defaultId: 0,
    cancelId: 1,
  });
  if (response !== 0) return false;

  try {
    if (!installed && !installExtension()) {
      throw new Error("Could not install the GNOME extension");
    }
    if (enableExtension()) {
      await activeWindowAsync();
      return true;
    }
  } catch (error) {
    Logging.instance().log(`GNOME extension setup: ${error}`, LogLevel.WARN);
  }

  await dialog.showMessageBox({
    type: "info",
    message: "Finish setting up GNOME window tracking",
    detail: `Log out and log back in so GNOME can load the extension, then start WakaTime again and enable it when prompted. If tracking remains unavailable, check ${extensionId} in the GNOME Extensions app for errors`,
  });
  return false;
}
