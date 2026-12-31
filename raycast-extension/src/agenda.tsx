import { Action, ActionPanel, closeMainWindow, Color, getPreferenceValues, Icon, List } from "@raycast/api";
import { useEffect, useState } from "react";
import {
  calendarIcon,
  emptyText,
  EventActions,
  GeneralActions,
  nothingPlanned,
  RepairActions,
  serviceIcon,
} from "./lib/actions";
import { agendaSections, type MeetingEvent } from "./lib/state";
import { useMeetingBar } from "./lib/use-meetingbar";

export default function Agenda() {
  const bar = useMeetingBar({ full: true, every: 15_000 });
  const [isShowingDetail, setIsShowingDetail] = useState(false);
  const [selected, setSelected] = useState<string>();
  const { state } = bar;
  const { showPast } = getPreferenceValues<{ showPast?: boolean }>();

  // Start at the next meeting, also when the ones that are over are listed above it. Refreshing keeps the selection.
  const nextEventId = state?.nextEventId;
  useEffect(() => {
    if (nextEventId) setSelected((current) => current ?? nextEventId);
  }, [nextEventId]);

  const toggleDetails = (
    <Action
      title={isShowingDetail ? "Hide Details" : "Show Details"}
      icon={Icon.Sidebar}
      shortcut={{ modifiers: ["ctrl", "shift"], key: "i" }}
      onAction={() => setIsShowingDetail(!isShowingDetail)}
    />
  );
  const empty = emptyText(bar, nothingPlanned(state));

  return (
    <List
      isLoading={bar.isLoading}
      isShowingDetail={isShowingDetail}
      selectedItemId={selected}
      searchBarPlaceholder="Search meetings, calendars and places"
    >
      <List.EmptyView
        title={empty.title}
        description={empty.subtitle}
        icon={Icon.Calendar}
        actions={
          <ActionPanel>
            <RepairActions bar={bar} />
            <GeneralActions bar={bar} />
          </ActionPanel>
        }
      />
      {state?.isSignInExpired && (
        <List.Item
          title={state.widget.title}
          subtitle={isShowingDetail ? undefined : state.widget.details}
          icon={{ source: Icon.Warning, tintColor: state.widget.color }}
          detail={<List.Item.Detail markdown={state.widget.details} />}
          actions={
            <ActionPanel>
              <RepairActions bar={bar} />
              <GeneralActions bar={bar} />
            </ActionPanel>
          }
        />
      )}
      {state &&
        agendaSections(state, { showPast }).map(({ title, subtitle, events }) => (
          <List.Section key={`${title}-${events[0].id}`} title={title} subtitle={subtitle}>
            {events.map((event) => (
              <List.Item
                key={event.id}
                id={event.id}
                title={event.title}
                subtitle={isShowingDetail ? undefined : when(event)}
                icon={{ value: calendarIcon(event), tooltip: event.calendar ?? event.day }}
                keywords={[event.calendar, event.location, event.organizer, event.service].filter((x) => x != null)}
                accessories={isShowingDetail ? undefined : accessories(event, event.id === nextEventId)}
                detail={<EventDetail event={event} />}
                actions={
                  <ActionPanel>
                    <RepairActions bar={bar} />
                    <EventActions bar={bar} event={event} />
                    {toggleDetails}
                    <GeneralActions bar={bar} />
                  </ActionPanel>
                }
              />
            ))}
          </List.Section>
        ))}
      {state && state.bookmarks.length > 0 && (
        <List.Section title="Bookmarks">
          {state.bookmarks.map((bookmark) => (
            <List.Item
              key={bookmark.url}
              title={bookmark.name || bookmark.url}
              icon={bookmark.serviceIcon ? serviceIcon(bookmark.serviceIcon) : Icon.Bookmark}
              detail={<List.Item.Detail markdown={bookmark.url} />}
              actions={
                <ActionPanel>
                  <Action
                    title="Open Bookmark"
                    icon={Icon.Bookmark}
                    onAction={async () => {
                      await closeMainWindow({ clearRootSearch: true });
                      await bar.run({ command: "open-bookmark", url: bookmark.url });
                    }}
                  />
                  <Action.CopyToClipboard title="Copy Link" content={bookmark.url} />
                  <GeneralActions bar={bar} />
                </ActionPanel>
              }
            />
          ))}
        </List.Section>
      )}
    </List>
  );
}

/** The heading of the next meeting doesn't say its day, so the meeting does when that isn't today. */
function when(event: MeetingEvent): string {
  const isToday = event.isCurrent || new Date(event.start).toDateString() === new Date().toDateString();
  return isToday ? event.time : `${event.day} ${event.time}`;
}

function accessories(event: MeetingEvent, isNext: boolean): List.Item.Accessory[] {
  return [
    ...(event.isDismissed ? [{ icon: Icon.BellDisabled, tooltip: "Dismissed" }] : []),
    ...(event.isCurrent || isNext
      ? [{ tag: { value: event.countdown, color: event.color } }]
      : event.isPast || event.isAllDay
        ? []
        : [{ text: { value: event.countdown, color: Color.SecondaryText } }]),
    ...(event.meetingUrl ? [{ icon: serviceIcon(event.serviceIcon), tooltip: event.service ?? "Meeting link" }] : []),
  ];
}

function EventDetail({ event }: { event: MeetingEvent }) {
  const { Label, Separator } = List.Item.Detail.Metadata;
  return (
    <List.Item.Detail
      // Notes are plain text from the invitation; a code block keeps them from being read as Markdown.
      markdown={event.notes ? "```\n" + event.notes.replaceAll("```", "'''") + "\n```" : undefined}
      metadata={
        <List.Item.Detail.Metadata>
          <Label title={event.day} text={event.time} />
          <Label title="Status" text={event.countdown} />
          <Separator />
          {event.calendar && <Label title="Calendar" text={event.calendar} icon={calendarIcon(event)} />}
          {event.organizer && <Label title="Organizer" text={event.organizer} />}
          {event.location && <Label title="Location" text={event.location} />}
          {event.service && <Label title="Meeting link" text={event.service} icon={serviceIcon(event.serviceIcon)} />}
        </List.Item.Detail.Metadata>
      }
    />
  );
}
