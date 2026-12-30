import { groupByDay, nextEvent, remainingEvents, type MeetingEvent, type State } from "./state.ts";
import { bars, clock, hours, lanes } from "./timeline.ts";

// Draws the MeetingBar popup as an SVG picture, a little wider so it fills a Raycast window. Sizes and colors follow
// Views/PopupWindow.xaml and Views/DayTimelineControl.cs in the app.

const width = 700;
const font = "Segoe UI, Segoe UI Emoji, sans-serif";

const themes = {
  dark: { ink: "#F7F8FC", muted: "#B8B8B8", card: "#FFFFFF", cardOpacity: 0.07, now: "#D0D0D0", alert: "#FF6B6B" },
  light: { ink: "#1B1B1F", muted: "#66666C", card: "#000000", cardOpacity: 0.05, now: "#4A4A50", alert: "#C42B2B" },
};
type Theme = (typeof themes)["dark"];

export type OverviewOptions = {
  now: number;
  appearance: "dark" | "light";
  showPast?: boolean;
  /** Returns a meeting service's icon as a data URI. */
  serviceIcon: (name: string) => string | undefined;
};

export function drawOverview(state: State, options: OverviewOptions): string {
  const theme = themes[options.appearance];
  const parts = [
    drawTimeline(state, options.now, theme),
    drawCard(state, options, theme),
    drawEvents(state, options, theme),
  ];
  let height = 0;
  const body = parts.map((part) => {
    const placed = `<g transform="translate(0 ${height})">${part.svg}</g>`;
    height += part.height;
    return placed;
  });
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="${font}">` +
    `<defs><linearGradient id="fade"><stop offset=".92" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>` +
    `${body.join("")}</svg>`
  );
}

type Part = { svg: string; height: number };

function drawTimeline(state: State, now: number, theme: Theme): Part {
  const { timeline } = state;
  const [gridTop, laneHeight, barHeight] = [38, 17, 14];
  const gridBottom = gridTop + 7 + lanes * laneHeight + 4;
  const x = (time: number) => round(((time - timeline.start) / (timeline.end - timeline.start)) * width);

  const grid = hours(timeline).map(({ time, isMidnight, hasLabel }) => {
    const line = `<line x1="${x(time)}" x2="${x(time)}" y1="${isMidnight ? 15 : gridTop}" y2="${gridBottom}" stroke="#7A7A7A" stroke-opacity="${isMidnight ? 0.6 : 0.35}"/>`;
    if (!hasLabel) return line;
    const at = Math.min(Math.max(x(time), 18), width - 18);
    return (
      line +
      text(clock(state, time, true), at, 30, {
        size: 11,
        weight: isMidnight ? 600 : 400,
        fill: theme.muted,
        anchor: "middle",
      })
    );
  });

  const meetings = bars(state).map(({ event, start, end, lane }) => {
    const barWidth = Math.max(4, round(x(end) - x(start)));
    const top = gridTop + 7 + lane * laneHeight;
    const outline = event.isCurrent ? ` stroke="${theme.ink}" stroke-width="1.5"` : "";
    const bar = `<rect x="${x(start)}" y="${top}" width="${barWidth}" height="${barHeight}" rx="4" fill="${color(event)}"${outline}/>`;
    const title =
      barWidth < 40
        ? ""
        : clipped(
            x(start) + 5,
            top,
            barWidth - 8,
            barHeight,
            text(event.title, 0, 11, { size: 10.5, weight: 600, fill: "#fff" }),
          );
    return `<g opacity="${event.isDismissed || event.isPast ? 0.42 : 1}">${bar}${title}</g>`;
  });

  const isVisible = now >= timeline.start && now <= timeline.end;
  const marker = isVisible
    ? `<line x1="${x(now)}" x2="${x(now)}" y1="${gridTop - 2}" y2="${gridBottom}" stroke="${theme.now}" stroke-width="2"/><circle cx="${x(now)}" cy="${gridTop - 2}" r="4" fill="${theme.now}"/>`
    : "";
  const heading = { size: 11, weight: 600, fill: theme.muted };
  return {
    svg: [
      text(timeline.day, 0, 11, heading),
      timeline.date ? text(timeline.date, width, 11, { ...heading, anchor: "end" }) : "",
      ...grid,
      ...meetings,
      marker,
    ].join(""),
    height: gridBottom + 14,
  };
}

/** The current or next meeting, or why there is none. */
function drawCard(state: State, { serviceIcon }: OverviewOptions, theme: Theme): Part {
  const next = state.isSignInExpired ? undefined : nextEvent(state);
  const height = 92;
  const icon = next?.meetingUrl ? drawService(next, serviceIcon, width - 65, 28, 36, theme) : "";
  const textWidth = width - 32 - (icon ? 70 : 0);
  return {
    svg: [
      `<rect width="${width}" height="${height}" rx="11" fill="${theme.card}" fill-opacity="${theme.cardOpacity}"/>`,
      next ? `<rect y="14" width="4" height="${height - 28}" rx="2" fill="${color(next)}"/>` : "",
      text(state.widget.header, 18, 26, {
        size: 11,
        weight: 600,
        fill: state.isSignInExpired ? theme.alert : theme.muted,
      }),
      clipped(
        18,
        30,
        textWidth,
        32,
        text(next?.title ?? state.widget.title, 0, 23, { size: 21, weight: 600, fill: theme.ink }),
      ),
      clipped(18, 62, textWidth, 20, text(state.widget.details, 0, 14, { size: 13, fill: theme.muted })),
      icon,
    ].join(""),
    height: height + 14,
  };
}

function drawEvents(state: State, options: OverviewOptions, theme: Theme): Part {
  const { now, showPast } = options;
  // Everything the timeline covers, and on quiet days at least what comes next.
  const remaining = remainingEvents(state, now).filter((event, i) => i < 5 || event.start < state.timeline.end);
  const events = [...(showPast ? state.events.filter((event) => event.isPast) : []), ...remaining];

  let height = 0;
  const rows = groupByDay(events).flatMap((group, i) => {
    const isToday = i === 0 && group.title === state.timeline.day;
    const divider = isToday ? "" : drawDivider(group.title, height + 14, theme);
    if (!isToday) height += 30;
    return [
      divider,
      ...group.events.map((event) => {
        const row = `<g transform="translate(0 ${height})" opacity="${event.isPast ? 0.42 : 1}">${drawRow(event, options, theme)}</g>`;
        height += 50;
        return row;
      }),
    ];
  });
  return { svg: rows.join(""), height };
}

/** The day's name in the middle of a horizontal line. */
function drawDivider(day: string, y: number, theme: Theme): string {
  const gap = day.length * 4 + 14;
  const line = (from: number, to: number) =>
    `<line x1="${from}" x2="${to}" y1="${y}" y2="${y}" stroke="#7A7A7A" stroke-opacity=".4"/>`;
  return (
    line(0, width / 2 - gap) +
    text(day, width / 2, y + 4, { size: 11, weight: 600, fill: theme.muted, anchor: "middle" }) +
    line(width / 2 + gap, width)
  );
}

function drawRow(event: MeetingEvent, { serviceIcon }: OverviewOptions, theme: Theme): string {
  const small = { size: 12, fill: theme.muted };
  const strong = { size: 14, weight: 600, fill: theme.ink };
  const icons = [
    event.meetingUrl ? drawService(event, serviceIcon, width - 36, 13, 20, theme) : "",
    event.isDismissed ? drawMuted(event.meetingUrl ? width - 80 : width - 36, 13, theme) : "",
  ];
  const textWidth = width - 124 - 90;
  return [
    `<rect y="4" width="4" height="40" rx="2" fill="${color(event)}"/>`,
    clipped(18, 4, 98, 20, text(event.startTime, 0, 15, strong)),
    clipped(18, 24, 98, 18, text(event.isAllDay ? "" : event.countdown, 0, 13, small)),
    clipped(124, 4, textWidth, 20, text(event.title, 0, 15, strong)),
    clipped(124, 24, textWidth, 18, text(event.calendar ?? "", 0, 13, small)),
    ...icons,
  ].join("");
}

function drawService(
  event: MeetingEvent,
  serviceIcon: OverviewOptions["serviceIcon"],
  x: number,
  y: number,
  size: number,
  theme: Theme,
): string {
  const icon = event.serviceIcon && serviceIcon(event.serviceIcon);
  const pad = round(size * 0.4);
  const button = `<rect x="${x - pad}" y="${y - pad}" width="${size + 2 * pad}" height="${size + 2 * pad}" rx="7" fill="${theme.card}" fill-opacity="${theme.cardOpacity}"/>`;
  if (icon) return `${button}<image x="${x}" y="${y}" width="${size}" height="${size}" href="${icon}"/>`;
  // Lucide's video icon, which the app shows for services it has no logo for.
  return `${button}${lucide(x, y, size, theme.ink, '<path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5"/><rect x="2" y="6" width="14" height="12" rx="2"/>')}`;
}

const drawMuted = (x: number, y: number, theme: Theme) =>
  lucide(
    x,
    y,
    20,
    theme.muted,
    '<path d="M16 9a5 5 0 0 1 .95 2.293"/><path d="M19.364 5.636a9 9 0 0 1 1.889 9.96"/><path d="m2 2 20 20"/><path d="m7 7-.587.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298V11"/>',
  );

const lucide = (x: number, y: number, size: number, stroke: string, paths: string) =>
  `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;

type TextStyle = { size: number; weight?: number; fill: string; anchor?: "middle" | "end" };

const text = (value: string, x: number, y: number, { size, weight = 400, fill, anchor }: TextStyle) =>
  `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${fill}"${anchor ? ` text-anchor="${anchor}"` : ""}>${escape(value)}</text>`;

/** SVG can't shorten a long text, so it fades out at the edge of its box. */
function clipped(x: number, y: number, boxWidth: number, height: number, content: string): string {
  const id = `fade-${round(boxWidth)}-${height}`;
  return (
    `<svg x="${x}" y="${y}" width="${round(boxWidth)}" height="${height}">` +
    `<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="${round(boxWidth)}" height="${height}"><rect width="${round(boxWidth)}" height="${height}" fill="url(#fade)"/></mask>` +
    `<g mask="url(#${id})">${content}</g></svg>`
  );
}

const color = (event: MeetingEvent) => (/^#[0-9a-f]{6}$/i.test(event.color) ? event.color : "#6D7CFF");

const round = (value: number) => Math.round(value * 10) / 10;

const entities: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };

/** Titles come from other people's invitations: one stray character would keep the whole picture from loading. */
export const escape = (value: string) =>
  value
    // eslint-disable-next-line no-control-regex
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, "")
    .replace(/[&<>"]/g, (character) => entities[character]);
