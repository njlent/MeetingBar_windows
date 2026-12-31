import { ActionPanel, Color, Icon, Widget } from "@raycast/api";
import {
  calendarIcon,
  emptyText,
  EventActions,
  GeneralActions,
  nothingPlanned,
  RepairActions,
  serviceIcon,
} from "../lib/actions";
import { nextEvent } from "../lib/state";
import { useMeetingBar } from "../lib/use-meetingbar";

/** The taskbar widget: same meeting, title, time, color and highlight, following the same settings. */
export default function NextMeeting() {
  const bar = useMeetingBar();
  const { state } = bar;
  const event = nextEvent(state);
  const isSignInExpired = state?.isSignInExpired === true;

  const actions = (
    <ActionPanel>
      <RepairActions bar={bar} />
      {event && <EventActions bar={bar} event={event} />}
      <GeneralActions bar={bar} openAgenda />
    </ActionPanel>
  );

  return (
    <Widget.List isLoading={bar.isLoading} actions={actions}>
      <Widget.EmptyState {...emptyText(bar, nothingPlanned(state))} />
      {state && isSignInExpired && (
        <Widget.List.Item
          id="sign-in"
          title={state.widget.title}
          subtitle={{ value: state.widget.header, color: state.widget.color }}
          icon={{ value: { source: Icon.CircleFilled, tintColor: state.widget.color }, tooltip: state.widget.details }}
          actions={actions}
        />
      )}
      {state && event && !isSignInExpired && (
        <Widget.List.Item
          id={event.id}
          title={state.widget.title || state.widget.header}
          subtitle={{
            value: state.widget.time || state.widget.header,
            color: state.widget.isHighlighted ? event.color : Color.SecondaryText,
          }}
          icon={
            state.widget.showIcon
              ? { value: calendarIcon(event), tooltip: event.calendar ?? state.widget.header }
              : undefined
          }
          accessories={
            event.meetingUrl
              ? [{ icon: serviceIcon(event.serviceIcon), tooltip: event.service ?? "Meeting link" }]
              : undefined
          }
          actions={actions}
        />
      )}
    </Widget.List>
  );
}
