import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer, type Socket } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { ClosedError, NotRunningError, send } from "../src/lib/client.ts";

const newPipe = () =>
  process.platform === "win32"
    ? `\\\\.\\pipe\\meetingbar-test-${randomUUID()}`
    : join(tmpdir(), `${randomUUID()}.sock`);

/** Stands in for MeetingBar: answers every request line with whatever `answer` does. */
async function serve(t: TestContext, answer: (socket: Socket, request: string) => void): Promise<string> {
  const pipe = newPipe();
  const server = createServer((socket) => {
    socket.on("error", () => {});
    socket.setEncoding("utf8");
    let received = "";
    socket.on("data", (chunk: string) => {
      received += chunk;
      if (received.endsWith("\n")) answer(socket, received.trim());
    });
  });
  await new Promise<void>((resolve) => server.listen(pipe, resolve));
  t.after(() => server.close());
  return pipe;
}

test("returns the state, also when it arrives in pieces", async (t) => {
  const requests: string[] = [];
  const title = "Übergabe 会議 ".repeat(5000);
  const pipe = await serve(t, (socket, request) => {
    requests.push(request);
    const reply = Buffer.from(JSON.stringify({ ok: true, state: { status: title } }) + "\n");
    socket.write(reply.subarray(0, 40));
    setTimeout(() => socket.write(reply.subarray(40)), 20);
  });
  const state = await send({ command: "join", eventId: "A::b" }, { pipe });
  assert.equal(state.status, title);
  assert.deepEqual(requests, ['{"command":"join","eventId":"A::b"}']);
});

test("explains why a request failed", async (t) => {
  const replies = [
    { ok: false, error: "no-meeting" },
    { ok: false, error: "failed", message: "Browser not found" },
    { ok: false, error: "something-new" },
  ];
  const pipe = await serve(t, (socket) => socket.write(JSON.stringify(replies.shift()) + "\n"));
  await assert.rejects(send({ command: "join" }, { pipe }), { message: "There is no meeting to join" });
  await assert.rejects(send({ command: "join" }, { pipe }), { message: "Browser not found" });
  await assert.rejects(send({ command: "join" }, { pipe }), { message: "MeetingBar couldn't do this" });
});

test("tells a stopped MeetingBar from one that closes or hangs", async (t) => {
  await assert.rejects(send({ command: "state" }, { pipe: newPipe() }), NotRunningError);
  const closing = await serve(t, (socket) => socket.end());
  await assert.rejects(send({ command: "quit" }, { pipe: closing }), ClosedError);
  const hanging = await serve(t, () => {});
  await assert.rejects(send({ command: "state" }, { pipe: hanging, timeout: 50 }), /didn't answer in time/);
});
