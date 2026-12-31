import type { MeetingEvent, State } from "../src/lib/state.ts";

export const at = (day: number, hour: number, minute = 0) => new Date(2027, 0, 4 + day, hour, minute).getTime();

export function event(id: string, start: number, end: number, more: Partial<MeetingEvent> = {}): MeetingEvent {
  return {
    id,
    title: id,
    start,
    end,
    day: new Date(start).toDateString(),
    time: "",
    startTime: "",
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

/** A state whose timeline covers 6:00 to 22:00 of the first day. */
export const state = (events: MeetingEvent[], nextEventId: string | null = null, more: Partial<State> = {}) =>
  ({
    events,
    nextEventId,
    use24HourClock: true,
    isSignInExpired: false,
    widget: { header: "CURRENT MEETING", title: "", details: "" },
    timeline: { start: at(0, 6), end: at(0, 22), day: "TODAY", date: null },
    ...more,
  }) as State;
