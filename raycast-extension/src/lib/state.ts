/** What MeetingBar shows, as sent by LauncherBridge in the app. Texts are ready to display in MeetingBar's language. */
export type State = {
  version: string;
  executable: string;
  isLoading: boolean;
  status: string;
  isSignInExpired: boolean;
  use24HourClock: boolean;
  canCreate: boolean;
  canOpenCalendar: boolean;
  nextEventId: string | null;
  widget: {
    header: string;
    /** Follows the taskbar's title setting, so it can be generic or empty to keep titles private. */
    title: string;
    /** Empty when the taskbar hides the time. */
    time: string;
    details: string;
    color: string;
    showIcon: boolean;
    isHighlighted: boolean;
  };
  events: MeetingEvent[];
  bookmarks: { name: string; url: string; serviceIcon: string | null }[];
};

export type MeetingEvent = {
  id: string;
  title: string;
  /** Milliseconds since the Unix epoch, like `end`. */
  start: number;
  end: number;
  day: string;
  time: string;
  countdown: string;
  isAllDay: boolean;
  isCurrent: boolean;
  isPast: boolean;
  isDismissed: boolean;
  isTentative: boolean;
  isDeclined: boolean;
  color: string;
  calendar: string | null;
  location: string | null;
  service: string | null;
  /** File name in assets/services, without its extension. */
  serviceIcon: string | null;
  meetingUrl: string | null;
  canOpen: boolean;
  canOpenMap: boolean;
  /** Only in a full state. */
  organizer?: string | null;
  /** Only in a full state. */
  notes?: string | null;
};

const minute = 60_000;

export const nextEvent = (state: State | undefined) => state?.events.find((event) => event.id === state.nextEventId);

/** The meetings still to come, led by the one in the taskbar. All-day events follow the timed ones of their day. */
export function upcomingEvents(state: State): MeetingEvent[] {
  const rank = (event: MeetingEvent) => (event.id === state.nextEventId ? -Infinity : startOfDay(event.start));
  return state.events
    .filter((event) => !event.isPast && !event.isDismissed)
    .sort((a, b) => {
      if (rank(a) !== rank(b)) return rank(a) - rank(b);
      return Number(a.isAllDay) - Number(b.isAllDay) || a.start - b.start;
    });
}

export function groupByDay(events: MeetingEvent[]): { day: string; events: MeetingEvent[] }[] {
  const days: { day: string; events: MeetingEvent[] }[] = [];
  for (const event of events) {
    const last = days.at(-1);
    if (last?.day === event.day) last.events.push(event);
    else days.push({ day: event.day, events: [event] });
  }
  return days;
}

export type DayTimeline = {
  day: string;
  /** Edges of the chart: half an hour before the first and after the last meeting, within the day. */
  start: number;
  end: number;
  /** When the first meeting starts and the last one ends. */
  from: number;
  to: number;
  remaining: number;
  color: string;
  /** How many meetings run at a time, as a line with a step at every start and end. */
  points: { time: number; value: number }[];
};

/** One timeline for today and each later day that has timed meetings. */
export function dayTimelines(state: State, now = Date.now()): DayTimeline[] {
  const today = startOfDay(now);
  const events = state.events.filter((event) => !event.isAllDay && !event.isDismissed && !event.isDeclined);
  const labels = new Map<number, string>();
  for (const event of events) {
    const day = startOfDay(event.start);
    if (day >= today && !labels.has(day)) labels.set(day, event.day);
  }

  return [...labels.entries()]
    .sort(([a], [b]) => a - b)
    .map(([dayStart, day]) => {
      const dayEnd = startOfNextDay(dayStart);
      const meetings = events
        .filter((event) => event.start < dayEnd && event.end > dayStart)
        .map((event) => ({ ...event, start: Math.max(event.start, dayStart), end: Math.min(event.end, dayEnd) }));
      const from = Math.min(...meetings.map((event) => event.start));
      const to = Math.max(...meetings.map((event) => event.end));
      const start = Math.max(dayStart, from - 30 * minute);
      const end = Math.min(dayEnd, to + 30 * minute);

      const running = (time: number) => meetings.filter((event) => event.start <= time && time < event.end).length;
      const changes = [...new Set(meetings.flatMap((event) => [event.start, event.end]))].sort((a, b) => a - b);
      const points = [{ time: start, value: running(start) }];
      for (const time of changes)
        points.push({ time: time - 1, value: running(time - 1) }, { time, value: running(time) });
      points.push({ time: end, value: 0 });

      return {
        day,
        start,
        end,
        from,
        to,
        remaining: meetings.filter((event) => event.end > now).length,
        color: meetings[0].color,
        points: points.filter((point) => point.time >= start && point.time <= end),
      };
    });
}

export function clock(state: State, time: number): string {
  return new Date(time).toLocaleTimeString(state.use24HourClock ? "en-GB" : "en-US", {
    hour: state.use24HourClock ? "2-digit" : "numeric",
    minute: "2-digit",
  });
}

function startOfDay(time: number): number {
  return new Date(time).setHours(0, 0, 0, 0);
}

// Not a fixed 24 hours: the day the clocks change is shorter or longer.
function startOfNextDay(dayStart: number): number {
  const date = new Date(dayStart);
  return date.setDate(date.getDate() + 1);
}
