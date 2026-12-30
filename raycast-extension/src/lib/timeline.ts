import type { MeetingEvent, State } from "./state";

// The popup's timeline, as numbers a chart or a picture can draw.

const hour = 3_600_000;

export type Hour = { time: number; isMidnight: boolean; hasLabel: boolean };

export function hours({ start, end }: State["timeline"]): Hour[] {
  const duration = (end - start) / hour;
  // These divide a day, so the labels never crowd the one at midnight.
  const labelInterval = duration <= 10 ? 2 : duration <= 17 ? 3 : 4;
  const result: Hour[] = [];
  // Counting from a local full hour, because some time zones are half an hour off.
  for (let time = new Date(start).setMinutes(60, 0, 0); time < end; time += hour) {
    const hourOfDay = new Date(time).getHours();
    result.push({ time, isMidnight: hourOfDay === 0, hasLabel: hourOfDay % labelInterval === 0 });
  }
  return result;
}

export type Bar = { event: MeetingEvent; start: number; end: number; lane: number };

export const lanes = 3;

/** One bar per timed meeting, cut at the timeline's edges. Meetings that overlap get lanes of their own. */
export function bars(state: State): Bar[] {
  const { start, end } = state.timeline;
  const laneEnds: number[] = [];
  return state.events
    .filter((event) => !event.isAllDay && event.end > start && event.start < end)
    .sort((a, b) => a.start - b.start || a.end - b.end)
    .map((event) => {
      const free = laneEnds.findIndex((laneEnd) => laneEnd <= event.start);
      const lane = free < 0 ? laneEnds.length : free;
      laneEnds[lane] = event.end;
      return {
        event,
        start: Math.max(event.start, start),
        end: Math.min(event.end, end),
        lane: Math.min(lane, lanes - 1),
      };
    });
}

// Raycast draws a chart as one line with a soft fill below it, and drops points when there are more.
const maxPoints = 120;
const meetingHeights = [0, 0.5, 0.68, 0.8];

/** The timeline as that line: a tick for every hour, a block for every meeting, and a full-height mark for now. */
export function chartPoints(state: State, now: number): { time: number; value: number }[] {
  const { start, end } = state.timeline;
  const meetings = bars(state).filter(({ event }) => !event.isDismissed && !event.isDeclined);
  const height = (time: number) => {
    const running = meetings.filter((meeting) => meeting.start <= time && time < meeting.end).length;
    return meetingHeights[Math.min(running, meetingHeights.length - 1)];
  };

  const draw = (step: number) => {
    const peaks = new Map<number, number>();
    hours(state.timeline).forEach(({ time, isMidnight }, i) => {
      if (isMidnight || (i + 1) % step === 0) peaks.set(time, isMidnight ? 0.4 : 0.2);
    });
    if (now >= start && now <= end) peaks.set(now, 1);

    const points = [{ time: start, value: height(start) }];
    const times = new Set([...peaks.keys(), ...meetings.flatMap((meeting) => [meeting.start, meeting.end])]);
    for (const time of [...times].filter((time) => time > start && time < end).sort((a, b) => a - b)) {
      const [before, after, peak] = [height(time - 1), height(time), peaks.get(time) ?? 0];
      if (before === after && peak <= before) continue;
      points.push({ time, value: before });
      if (peak > Math.max(before, after)) points.push({ time, value: peak });
      points.push({ time, value: after });
    }
    points.push({ time: end, value: points.at(-1)!.value });
    return points;
  };

  return [1, 2, 4, 24].map(draw).find((points) => points.length <= maxPoints) ?? draw(24);
}

export function clock(state: State, time: number, isShort = false): string {
  return new Date(time).toLocaleTimeString(state.use24HourClock ? "en-GB" : "en-US", {
    hour: state.use24HourClock ? "2-digit" : "numeric",
    minute: isShort && !state.use24HourClock ? undefined : "2-digit",
  });
}
