import { ActionPanel, Widget } from "@raycast/api";
import { emptyText, EventActions, GeneralActions, nothingPlanned, RepairActions } from "../lib/actions";
import { nextEvent } from "../lib/state";
import { useMeetingBar } from "../lib/use-meetingbar";

/** Raycast ticks the time itself, so this only has to switch from one meeting to the next. */
export default function MeetingTimer() {
  const bar = useMeetingBar();
  const { state } = bar;
  const event = nextEvent(state);
  const timed = event && !event.isAllDay ? event : undefined;

  return (
    <Widget.Timer
      isLoading={bar.isLoading}
      title={state?.widget.title || state?.widget.header || "Next meeting"}
      subtitle={timed?.time}
      endsAt={timed?.isCurrent ? timed.end : timed?.start}
      duration={timed?.isCurrent ? timed.end - timed.start : undefined}
      color={timed?.color}
      actions={
        <ActionPanel>
          <RepairActions bar={bar} />
          {event && <EventActions bar={bar} event={event} />}
          <GeneralActions bar={bar} openAgenda />
        </ActionPanel>
      }
    >
      <Widget.EmptyState
        {...emptyText(
          bar,
          event ? { title: state?.widget.title || event.day, subtitle: event.time } : nothingPlanned(state),
        )}
      />
    </Widget.Timer>
  );
}
