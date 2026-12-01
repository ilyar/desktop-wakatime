import { openWindowsAsync, WindowInfo } from "@miniben90/x-win";

import { Logging, LogLevel } from "../utils/logging";

let lastError = "";

export function reportTrackingError(error: unknown) {
  const message = String(error);
  if (message === lastError) return;
  lastError = message;
  Logging.instance().log(
    `Window tracking unavailable: ${message}`,
    LogLevel.WARN,
  );
}

export function resetTrackingError() {
  lastError = "";
}

export async function getOpenWindows(): Promise<WindowInfo[]> {
  try {
    return await openWindowsAsync();
  } catch (error) {
    reportTrackingError(error);
    return [];
  }
}
