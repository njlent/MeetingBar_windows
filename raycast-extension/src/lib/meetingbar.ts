import { Cache, closeMainWindow, getPreferenceValues, showHUD, showToast, Toast } from "@raycast/api";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { NotRunningError, send, type Request } from "./client";
import type { State } from "./state";

const cache = new Cache();

export async function request(request: Request): Promise<State> {
  // Refreshing waits for every calendar. Raycast stops widget actions after 30 seconds.
  const state = await send(request, { timeout: request.command === "refresh" ? 25_000 : undefined });
  if (cache.get("executable") !== state.executable) cache.set("executable", state.executable);
  return state;
}

/** Starts MeetingBar and waits until it has loaded its calendars, or for as long as is reasonable. */
export async function start(): Promise<State> {
  const executable = [
    getPreferenceValues<{ executable?: string }>().executable,
    cache.get("executable"),
    process.env.MEETINGBAR_EXE,
    process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, "Programs", "MeetingBar", "MeetingBar.exe"),
  ].find((path) => path && existsSync(path));
  if (!executable)
    throw new Error("MeetingBar.exe wasn't found. Start it once, or choose it in the extension settings");

  // Refreshing is what MeetingBar does on start anyway. Without a command, a running older version would open its popup.
  spawn(executable, ["--refresh"], { detached: true, stdio: "ignore" }).unref();

  let state: State | undefined;
  for (const deadline = Date.now() + 20_000; Date.now() < deadline;) {
    await sleep(400);
    try {
      state = await request({ command: "state" });
      if (!state.isLoading) return state;
    } catch (error) {
      if (!(error instanceof NotRunningError)) throw error;
    }
  }
  if (!state) throw new Error("MeetingBar didn't answer. Update it if it is older than this extension");
  return state;
}

/** Runs a request the user asked for, starting MeetingBar first if needed. */
export async function requestOrStart(action: Request): Promise<State> {
  try {
    return await request(action);
  } catch (error) {
    if (!(error instanceof NotRunningError)) throw error;
  }
  const toast = await showToast({ style: Toast.Style.Animated, title: "Starting MeetingBar…" });
  await start();
  const state = await request(action);
  await toast.hide();
  return state;
}

export async function showFailure(error: unknown): Promise<void> {
  await showToast({ style: Toast.Style.Failure, title: error instanceof Error ? error.message : String(error) });
}

/**
 * Runs a request for a command without a view. MeetingBar's own windows need the focus, so for those Raycast closes
 * first; otherwise it stays open until the request succeeded, to show what went wrong.
 */
export async function runCommand(action: Request, done?: string): Promise<void> {
  try {
    if (!done) await closeMainWindow({ clearRootSearch: true });
    await requestOrStart(action);
    if (done) await showHUD(done, { clearRootSearch: true });
  } catch (error) {
    await showFailure(error);
  }
}
