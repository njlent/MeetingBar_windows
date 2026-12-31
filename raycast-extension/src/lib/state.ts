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
  /** The part of the day the popup's timeline shows, in milliseconds since the Unix epoch. */
  timeline: { start: number; end: number; day: string; date: string | null };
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
  startTime: string;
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

export const nextEvent = (state: State | undefined) => state?.events.find((event) => event.id === state.nextEventId);

/** The meetings that are not over, by day. All-day events follow the timed ones of their day. */
export function remainingEvents(state: State, now = Date.now()): MeetingEvent[] {
  // A meeting that began on an earlier day and still runs belongs to today.
  const day = (event: MeetingEvent) => startOfDay(Math.max(event.start, now));
  return state.events
    .filter((event) => !event.isPast)
    .sort((a, b) => day(a) - day(b) || Number(a.isAllDay) - Number(b.isAllDay) || a.start - b.start);
}

/** The meetings still to attend, led by the one in the taskbar. */
export function upcomingEvents(state: State, now = Date.now()): MeetingEvent[] {
  const events = remainingEvents(state, now).filter((event) => !event.isDismissed);
  return [
    ...events.filter((event) => event.id === state.nextEventId),
    ...events.filter((event) => event.id !== state.nextEventId),
  ];
}

export type Section = { title: string; subtitle?: string; events: MeetingEvent[] };

/** The agenda in the popup's order: the current or next meeting under its heading, then the others by day. */
export function agendaSections(state: State, { showPast = false, now = Date.now() } = {}): Section[] {
  // While the sign-in is expired, the heading talks about that instead of the meeting.
  const next = state.isSignInExpired ? undefined : nextEvent(state);
  const past = showPast ? groupByDay(state.events.filter((event) => event.isPast)) : [];
  return [
    ...past.map((group) => ({ ...group, subtitle: "Past" })),
    ...(next ? [{ title: state.widget.header, events: [next] }] : []),
    ...groupByDay(remainingEvents(state, now).filter((event) => event !== next)),
  ];
}

export function groupByDay(events: MeetingEvent[]): Section[] {
  const days: Section[] = [];
  for (const event of events) {
    const last = days.at(-1);
    if (last?.title === event.day) last.events.push(event);
    else days.push({ title: event.day, events: [event] });
  }
  return days;
}

function startOfDay(time: number): number {
  return new Date(time).setHours(0, 0, 0, 0);
}
