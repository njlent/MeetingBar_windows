import { connect } from "node:net";
import { userInfo } from "node:os";
import type { State } from "./state.ts";

export type Request = {
  command:
    | "state"
    | "refresh"
    | "join"
    | "open-event"
    | "open-map"
    | "open-bookmark"
    | "dismiss"
    | "restore"
    | "sign-in"
    | "create"
    | "calendar"
    | "popup"
    | "settings"
    | "quit";
  /** The event to act on. Without one, `join` joins the next meeting. */
  eventId?: string;
  /** The address of the bookmark to open. */
  url?: string;
  /** Asks for every upcoming event, with its notes and organizer. */
  full?: boolean;
};

type Reply = { ok: true; state: State } | { ok: false; error: string; message?: string };

const messages: Record<string, string> = {
  "no-meeting": "There is no meeting to join",
  "no-link": "This meeting has no link to join",
  "no-create-url": "Set a create-meeting URL in MeetingBar Settings first",
  gone: "This is no longer in MeetingBar",
  unavailable: "MeetingBar can't do this right now",
  "unknown-command": "This needs a newer version of MeetingBar",
};

/** MeetingBar isn't running, or is too old to answer launchers. */
export class NotRunningError extends Error {
  constructor() {
    super("MeetingBar isn't running");
  }
}

/** MeetingBar closed the connection without answering, for example because it is quitting. */
export class ClosedError extends Error {
  constructor() {
    super("MeetingBar closed before it answered");
  }
}

// Must match LauncherPipeServer.DefaultName in the app.
const defaultPipe = () => `\\\\.\\pipe\\MeetingBar.Windows.Launcher.${userInfo().username}`;

/** Sends one request to the running MeetingBar and returns its state afterwards. */
export function send(request: Request, { pipe = defaultPipe(), timeout = 10_000 } = {}): Promise<State> {
  return new Promise((resolve, reject) => {
    const socket = connect(pipe);
    let received = "";

    const timer = setTimeout(() => finish(() => reject(new Error("MeetingBar didn't answer in time"))), timeout);
    // MeetingBar waits for this side to close first, so always close.
    function finish(settle: () => void) {
      clearTimeout(timer);
      socket.destroy();
      settle();
    }

    socket.setEncoding("utf8");
    socket.on("connect", () => socket.write(JSON.stringify(request) + "\n"));
    socket.on("data", (chunk: string) => {
      received += chunk;
      if (!chunk.includes("\n")) return;
      finish(() => {
        const reply = JSON.parse(received) as Reply;
        if (reply.ok) resolve(reply.state);
        else reject(new Error(messages[reply.error] ?? reply.message ?? "MeetingBar couldn't do this"));
      });
    });
    socket.on("error", (error: NodeJS.ErrnoException) =>
      finish(() => reject(error.code === "ENOENT" || error.code === "ECONNREFUSED" ? new NotRunningError() : error)),
    );
    socket.on("close", () => finish(() => reject(new ClosedError())));
  });
}
