import { ActionPanel, Color, Widget } from "@raycast/api";
import {
  calendarIcon,
  emptyText,
  EventActions,
  GeneralActions,
  nothingPlanned,
  RepairActions,
  serviceIcon,
} from "../lib/actions";
import { upcomingEvents } from "../lib/state";
import { useMeetingBar } from "../lib/use-meetingbar";

export default function UpcomingMeetings() {
  const bar = useMeetingBar();
  const today = new Date().toDateString();

  return (
    <Widget.List
      isLoading={bar.isLoading}
      layout={Widget.List.Layout.Rows}
      actions={
        <ActionPanel>
          <RepairActions bar={bar} />
          <GeneralActions bar={bar} openAgenda />
        </ActionPanel>
      }
    >
      <Widget.EmptyState {...emptyText(bar, nothingPlanned(bar.state))} />
      {bar.state &&
        upcomingEvents(bar.state)
          .slice(0, 12)
          .map((event) => {
            const isNotToday = !event.isCurrent && new Date(event.start).toDateString() !== today;
            return (
              <Widget.List.Item
                key={event.id}
                id={event.id}
                title={event.title}
                subtitle={isNotToday ? `${event.day} ${event.time}` : event.time}
                icon={{ value: calendarIcon(event), tooltip: event.calendar ?? event.day }}
                accessories={[
                  ...(event.isAllDay || isNotToday
                    ? []
                    : [
                        {
                          text: { value: event.countdown, color: event.isCurrent ? event.color : Color.SecondaryText },
                        },
                      ]),
                  ...(event.meetingUrl
                    ? [{ icon: serviceIcon(event.serviceIcon), tooltip: event.service ?? "Meeting link" }]
                    : []),
                ]}
                actions={
                  <ActionPanel>
                    <EventActions bar={bar} event={event} />
                    <GeneralActions bar={bar} openAgenda />
                  </ActionPanel>
                }
              />
            );
          })}
    </Widget.List>
  );
}
