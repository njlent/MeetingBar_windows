import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { agendaSections, upcomingEvents, type MeetingEvent, type Section } from "../src/lib/state.ts";
import { at, event, state } from "./fixtures.ts";

const ids = (events: MeetingEvent[]) => events.map((x) => x.id).join(" ");

test("upcoming meetings start with the one in the taskbar and end each day with all-day events", () => {
  const events = [
    event("holiday", at(0, 0), at(1, 0), { isAllDay: true }),
    event("over", at(0, 8), at(0, 9), { isPast: true }),
    event("free", at(0, 9), at(0, 12)),
    event("standup", at(0, 10), at(0, 11)),
    event("skipped", at(0, 11), at(0, 12), { isDismissed: true }),
    event("trip", at(1, 0), at(2, 0), { isAllDay: true }),
    event("review", at(1, 9), at(1, 10)),
  ];
  assert.equal(ids(upcomingEvents(state(events, "standup"), at(0, 9))), "standup free holiday review trip");
  assert.equal(ids(upcomingEvents(state(events), at(0, 9))), "free standup holiday review trip");
});

test("the agenda leads with the taskbar's meeting and leaves out what is over", () => {
  const events = [
    event("yesterday", at(-1, 9), at(-1, 10), { isPast: true }),
    event("trip", at(-2, 0), at(1, 0), { isAllDay: true, isCurrent: true, day: new Date(at(0, 0)).toDateString() }),
    event("over", at(0, 8), at(0, 9), { isPast: true }),
    event("muted", at(0, 10), at(0, 12), { isDismissed: true }),
    event("standup", at(0, 10), at(0, 11), { isCurrent: true }),
    event("review", at(1, 9), at(1, 10)),
  ];
  const agenda = state(events, "standup");
  const list = (sections: Section[]) => sections.map((x) => `${x.title}${x.subtitle ?? ""}: ${ids(x.events)}`);
  const day = (offset: number) => new Date(at(offset, 0)).toDateString();
  const now = at(0, 10, 30);
  const current = ["CURRENT MEETING: standup", `${day(0)}: muted trip`, `${day(1)}: review`];
  assert.deepEqual(list(agendaSections(agenda, { now })), current);
  assert.deepEqual(list(agendaSections(agenda, { now, showPast: true })), [
    `${day(-1)}Past: yesterday`,
    `${day(0)}Past: over`,
    ...current,
  ]);
  // The heading then is about the sign-in.
  assert.deepEqual(list(agendaSections({ ...agenda, isSignInExpired: true }, { now })), [
    `${day(0)}: muted standup trip`,
    `${day(1)}: review`,
  ]);
  assert.deepEqual(agendaSections(state([]), { showPast: true }), []);
});

test("every service icon MeetingBar can name is bundled", () => {
  const app = new URL("../../Views/MeetingServiceIconConverter.cs", import.meta.url);
  const named = [...readFileSync(app, "utf8").matchAll(/= "(\w+_icon)"/g)].map((match) => `${match[1]}.png`);
  const bundled = new Set(readdirSync(new URL("../assets/services", import.meta.url)));
  assert.ok(named.length > 50);
  assert.deepEqual(
    named.filter((name) => !bundled.has(name)),
    [],
  );
});
