import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { clock, dayTimelines, groupByDay, upcomingEvents, type MeetingEvent, type State } from "../src/lib/state.ts";

const at = (day: number, hour: number, minute = 0) => new Date(2027, 0, 4 + day, hour, minute).getTime();

function event(id: string, start: number, end: number, more: Partial<MeetingEvent> = {}): MeetingEvent {
  return {
    id,
    title: id,
    start,
    end,
    day: new Date(start).toDateString(),
    time: "",
    countdown: "",
    isAllDay: false,
    isCurrent: false,
    isPast: false,
    isDismissed: false,
    isTentative: false,
    isDeclined: false,
    color: "#0078D4",
    calendar: null,
    location: null,
    service: null,
    serviceIcon: null,
    meetingUrl: null,
    canOpen: false,
    canOpenMap: false,
    ...more,
  };
}

const state = (events: MeetingEvent[], nextEventId: string | null = null, use24HourClock = true) =>
  ({ events, nextEventId, use24HourClock }) as State;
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
  assert.equal(ids(upcomingEvents(state(events, "standup"))), "standup free holiday review trip");
  assert.equal(ids(upcomingEvents(state(events))), "free standup holiday review trip");
});

test("events are grouped by day in order", () => {
  const events = [event("a", at(0, 8), at(0, 9)), event("b", at(0, 9), at(0, 10)), event("c", at(1, 9), at(1, 10))];
  assert.deepEqual(
    groupByDay(events).map((group) => ids(group.events)),
    ["a b", "c"],
  );
});

test("a timeline steps up during meetings and higher where they overlap", () => {
  const events = [
    event("a", at(0, 9), at(0, 10)),
    event("b", at(0, 9, 30), at(0, 11)),
    event("c", at(0, 13), at(0, 14)),
  ];
  const [day, ...others] = dayTimelines(state(events), at(0, 10, 30));
  assert.equal(others.length, 0);
  assert.deepEqual([day.start, day.from, day.to, day.end], [at(0, 8, 30), at(0, 9), at(0, 14), at(0, 14, 30)]);
  assert.equal(day.remaining, 2);
  const value = (time: number) => day.points.findLast((point) => point.time <= time)?.value;
  assert.deepEqual(
    [at(0, 8, 45), at(0, 9), at(0, 9, 45), at(0, 10), at(0, 12), at(0, 13, 30), at(0, 14)].map(value),
    [0, 1, 2, 1, 0, 1, 0],
  );
  assert.ok(day.points.every((point, i) => i === 0 || point.time >= day.points[i - 1].time));
});

test("timelines skip past days and all-day, dismissed and declined events, and stay within their day", () => {
  const events = [
    event("yesterday", at(-1, 9), at(-1, 10)),
    event("late", at(0, 22), at(1, 2)),
    event("holiday", at(0, 0), at(1, 0), { isAllDay: true }),
    event("dismissed", at(0, 3), at(0, 4), { isDismissed: true }),
    event("declined", at(0, 5), at(0, 6), { isDeclined: true }),
    event("tomorrow", at(1, 9), at(1, 10)),
  ];
  const days = dayTimelines(state(events), at(0, 12));
  assert.deepEqual(
    days.map((day) => [day.start, day.end]),
    [
      [at(0, 21, 30), at(1, 0)],
      [at(1, 0), at(1, 10, 30)],
    ],
  );
  assert.equal(days[1].points[0].value, 1);
  assert.deepEqual(dayTimelines(state([]), at(0, 12)), []);
});

test("the clock follows MeetingBar's setting", () => {
  assert.equal(clock(state([], null, true), at(0, 9, 5)), "09:05");
  assert.equal(clock(state([], null, false), at(0, 14, 5)).replace(/\s/, " "), "2:05 PM");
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
