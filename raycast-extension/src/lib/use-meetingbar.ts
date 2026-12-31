import { useCallback, useEffect, useRef, useState } from "react";
import { showToast, Toast } from "@raycast/api";
import { NotRunningError, type Request } from "./client";
import { request, requestOrStart, showFailure, start } from "./meetingbar";
import type { State } from "./state";

export type MeetingBar = {
  state?: State;
  /** Why there is no current state. */
  error?: Error;
  isLoading: boolean;
  isRunning: boolean;
  /** Runs an action the user chose, then shows the state it led to. Returns whether it worked. */
  run: (action: Request) => Promise<boolean>;
  startMeetingBar: () => Promise<void>;
};

/** MeetingBar's state, kept current while the view or widget is on screen. */
export function useMeetingBar({ full = false, every = 5_000 } = {}): MeetingBar {
  const [result, setResult] = useState<{ state?: State; error?: Error }>({});
  // A slow poll must not overwrite the newer state an action returned.
  const version = useRef(0);

  const load = useCallback(async () => {
    const started = ++version.current;
    try {
      const state = await request({ command: "state", full });
      if (started === version.current) setResult({ state });
    } catch (error) {
      if (started !== version.current) return;
      // One late answer is no reason to empty the card, but a MeetingBar that is gone is.
      setResult(({ state }) => ({
        error: error as Error,
        state: error instanceof NotRunningError ? undefined : state,
      }));
    }
  }, [full]);

  useEffect(() => {
    let timer: NodeJS.Timeout;
    let isActive = true;
    async function poll() {
      await load();
      if (isActive) timer = setTimeout(poll, every);
    }
    poll();
    return () => {
      isActive = false;
      clearTimeout(timer);
    };
  }, [load, every]);

  const update = useCallback(async (action: () => Promise<State>) => {
    try {
      const state = await action();
      version.current++;
      setResult({ state });
      return true;
    } catch (error) {
      await showFailure(error);
      return false;
    }
  }, []);

  return {
    ...result,
    isLoading: !result.state && !result.error,
    isRunning: !(result.error instanceof NotRunningError),
    run: (action) => update(() => requestOrStart({ ...action, full })),
    startMeetingBar: async () => {
      const toast = await showToast({ style: Toast.Style.Animated, title: "Starting MeetingBar…" });
      if (await update(start)) await toast.hide();
      if (full) await load();
    },
  };
}
