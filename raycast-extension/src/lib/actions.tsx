import {
  Action,
  ActionPanel,
  closeMainWindow,
  Color,
  Icon,
  Keyboard,
  launchCommand,
  LaunchType,
  type Image,
} from "@raycast/api";
import type { Request } from "./client";
import type { MeetingEvent, State } from "./state";
import type { MeetingBar } from "./use-meetingbar";

export const serviceIcon = (name: string | null): Image.ImageLike => (name ? `services/${name}.png` : Icon.Video);

/** The colored bar in front of the popup's meetings, hollow while an invitation is only tentatively accepted. */
export const calendarIcon = (event: MeetingEvent): Image.ImageLike => ({
  source: event.isTentative ? "bar-tentative.svg" : "bar.svg",
  tintColor: event.isDismissed || event.isPast ? Color.SecondaryText : event.color,
});

/** Runs an action that opens another window. Raycast closes first so that window gets the focus. */
async function leaveRaycast(bar: MeetingBar, request: Request) {
  await closeMainWindow({ clearRootSearch: true });
  await bar.run(request);
}

/** The popup's actions for one event. Joining comes first when it is possible. */
export function EventActions({ bar, event }: { bar: MeetingBar; event: MeetingEvent }) {
  const eventId = event.id;
  return (
    <ActionPanel.Section>
      {event.meetingUrl && (
        <Action
          title="Join Meeting"
          icon={serviceIcon(event.serviceIcon)}
          onAction={() => leaveRaycast(bar, { command: "join", eventId })}
        />
      )}
      {event.canOpen && (
        <Action
          title="Open in Calendar"
          icon={Icon.Calendar}
          onAction={() => leaveRaycast(bar, { command: "open-event", eventId })}
        />
      )}
      {event.canOpenMap && (
        <Action
          title="Open Location in Maps"
          icon={Icon.Map}
          onAction={() => leaveRaycast(bar, { command: "open-map", eventId })}
        />
      )}
      {event.meetingUrl && (
        <Action.CopyToClipboard
          title="Copy Meeting Link"
          content={event.meetingUrl}
          shortcut={Keyboard.Shortcut.Common.Copy}
        />
      )}
      {!event.isPast && !event.isDismissed && (
        <Action
          title="Dismiss Meeting"
          icon={Icon.BellDisabled}
          shortcut={Keyboard.Shortcut.Common.Remove}
          onAction={() => bar.run({ command: "dismiss", eventId })}
        />
      )}
      {!event.isPast && event.isDismissed && (
        <Action
          title="Restore Meeting"
          icon={Icon.Bell}
          shortcut={Keyboard.Shortcut.Common.Remove}
          onAction={() => bar.run({ command: "restore", eventId })}
        />
      )}
    </ActionPanel.Section>
  );
}

/** Starting MeetingBar or signing in again, while either is needed. */
export function RepairActions({ bar }: { bar: MeetingBar }) {
  if (!bar.isRunning) return <Action title="Start MeetingBar" icon={Icon.Play} onAction={bar.startMeetingBar} />;
  if (!bar.state?.isSignInExpired) return null;
  return <Action title="Sign in Again" icon={Icon.Person} onAction={() => leaveRaycast(bar, { command: "sign-in" })} />;
}

/** What the popup and tray menu offer besides events. */
export function GeneralActions({ bar, openAgenda = false }: { bar: MeetingBar; openAgenda?: boolean }) {
  if (!bar.isRunning) return null;
  return (
    <ActionPanel.Section title="MeetingBar">
      {openAgenda && (
        <Action
          title="Open Agenda"
          icon={Icon.List}
          onAction={() => launchCommand({ name: "agenda", type: LaunchType.UserInitiated })}
        />
      )}
      {bar.state?.canCreate && (
        <Action
          title="Create Meeting"
          icon={Icon.Plus}
          shortcut={Keyboard.Shortcut.Common.New}
          onAction={() => leaveRaycast(bar, { command: "create" })}
        />
      )}
      {bar.state?.canOpenCalendar && (
        <Action
          title="Open Calendar"
          icon={Icon.Calendar}
          onAction={() => leaveRaycast(bar, { command: "calendar" })}
        />
      )}
      <Action title="Open MeetingBar" icon={Icon.AppWindow} onAction={() => leaveRaycast(bar, { command: "popup" })} />
      <Action
        title="Refresh Calendars"
        icon={Icon.ArrowClockwise}
        shortcut={Keyboard.Shortcut.Common.Refresh}
        onAction={() => bar.run({ command: "refresh" })}
      />
      <Action
        title="MeetingBar Settings"
        icon={Icon.Gear}
        onAction={() => leaveRaycast(bar, { command: "settings" })}
      />
    </ActionPanel.Section>
  );
}

/** What to say when there is nothing to list, with `nothing` for when all is well. */
export function emptyText(bar: MeetingBar, nothing: { title: string; subtitle?: string }) {
  if (!bar.isRunning) return { title: "MeetingBar isn't running", subtitle: "Press Enter to start it" };
  if (bar.error) return { title: "MeetingBar isn't available", subtitle: bar.error.message };
  if (bar.state?.isLoading) return { title: "Loading calendars…" };
  return nothing;
}

export const nothingPlanned = (state: State | undefined) => ({
  title: state?.widget.title || "No upcoming meetings",
  subtitle: state?.status,
});
