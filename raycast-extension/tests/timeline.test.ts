import assert from "node:assert/strict";
import { test } from "node:test";
import { bars, chartPoints, clock, hours } from "../src/lib/timeline.ts";
import { at, event, state } from "./fixtures.ts";

const range = (start: number, end: number) => ({ start, end, day: "TODAY", date: null });

test("the timeline has a line for every full hour inside it", () => {
  const lines = hours(range(at(0, 21, 30), at(1, 1)));
  assert.deepEqual(
    lines.map((line) => line.time),
    [at(0, 22), at(0, 23), at(1, 0)],
  );
  assert.deepEqual(
    lines.map((line) => line.isMidnight),
    [false, false, true],
  );
  const labels = (length: number) =>
    hours(range(at(0, 17, 30), at(0, 17, 30) + length * 3_600_000))
      .filter((line) => line.hasLabel)
      .map((line) => new Date(line.time).getHours());
  assert.deepEqual(labels(8), [18, 20, 22, 0]);
  assert.deepEqual(labels(14), [18, 21, 0, 3, 6]);
  assert.deepEqual(labels(20), [20, 0, 4, 8, 12]);
});

test("meetings that overlap get lanes, and the timeline's edges cut them", () => {
  const events = [
    event("early", at(0, 5), at(0, 7)),
    event("a", at(0, 9), at(0, 11)),
    event("b", at(0, 10), at(0, 12)),
    event("c", at(0, 11), at(0, 13)),
    event("d", at(0, 11, 30), at(0, 12)),
    event("e", at(0, 11, 45), at(0, 12)),
    event("holiday", at(0, 0), at(1, 0), { isAllDay: true }),
    event("tomorrow", at(1, 9), at(1, 10)),
  ];
  const result = bars(state(events));
  assert.equal(result.map((bar) => `${bar.event.id}${bar.lane}`).join(" "), "early0 a0 b1 c0 d2 e2");
  assert.equal(result[0].start, at(0, 6));
});

test("the chart rises during meetings, higher where they overlap, and marks now over its full height", () => {
  const events = [
    event("a", at(0, 9), at(0, 10)),
    event("b", at(0, 9, 30), at(0, 11)),
    event("declined", at(0, 14), at(0, 15), { isDeclined: true }),
    event("dismissed", at(0, 16), at(0, 17), { isDismissed: true }),
  ];
  const points = chartPoints(state(events), at(0, 10, 30));
  const value = (time: number) => points.findLast((point) => point.time <= time)!.value;
  assert.ok(value(at(0, 9, 15)) > 0);
  assert.ok(value(at(0, 9, 45)) > value(at(0, 9, 15)));
  assert.equal(value(at(0, 10, 15)), value(at(0, 9, 15)));
  assert.deepEqual([at(0, 8, 30), at(0, 11), at(0, 14, 30), at(0, 16, 30)].map(value), [0, 0, 0, 0]);
  const highest = points.filter((point) => point.value === 1);
  assert.deepEqual(highest, [{ time: at(0, 10, 30), value: 1 }]);
  assert.deepEqual([points[0].time, points.at(-1)!.time], [at(0, 6), at(0, 22)]);
  assert.ok(points.every((point, i) => i === 0 || point.time >= points[i - 1].time));
});

test("the chart stays within the points Raycast draws", () => {
  const events = Array.from({ length: 12 }, (_, i) => event(`m${i}`, at(0, 8 + i, 10), at(0, 8 + i, 50)));
  const wide = state(events, null, { timeline: range(at(-1, 0), at(2, 0)) });
  assert.ok(chartPoints(wide, at(0, 12, 30)).length <= 120);
  // A meeting that runs over both edges fills the chart.
  const all = chartPoints(state([event("long", at(-1, 0), at(2, 0))]), at(3, 0));
  assert.ok(all.every((point) => point.value > 0));
});

test("the clock follows MeetingBar's setting", () => {
  const plain = (text: string) => text.replace(/\s/, " ");
  const at12 = state([], null, { use24HourClock: false });
  assert.equal(clock(state([]), at(0, 9, 5)), "09:05");
  assert.equal(clock(state([]), at(0, 9), true), "09:00");
  assert.equal(plain(clock(at12, at(0, 14, 5))), "2:05 PM");
  assert.equal(plain(clock(at12, at(0, 14), true)), "2 PM");
});
