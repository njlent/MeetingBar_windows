import { ActionPanel, Widget } from "@raycast/api";
import { emptyText, GeneralActions, nothingPlanned, RepairActions } from "../lib/actions";
import { clock, dayTimelines } from "../lib/state";
import { useMeetingBar } from "../lib/use-meetingbar";

/** The popup's timeline as one line per day: raised during meetings, higher where they overlap. */
export default function DayTimeline() {
  const bar = useMeetingBar();
  const { state } = bar;

  return (
    <Widget.Charts
      isLoading={bar.isLoading}
      actions={
        <ActionPanel>
          <RepairActions bar={bar} />
          <GeneralActions bar={bar} isWidget />
        </ActionPanel>
      }
    >
      <Widget.EmptyState {...emptyText(bar, nothingPlanned(state))} />
      {state &&
        dayTimelines(state)
          .slice(0, 12)
          .map((day) => (
            <Widget.Charts.Item
              key={day.start}
              title={day.day}
              accessories={[
                { text: `${clock(state, day.from)} – ${clock(state, day.to)}` },
                { text: day.remaining ? `${day.remaining} left` : "Done" },
              ]}
              color={day.color}
              points={day.points}
              min={0}
              start={day.start}
              end={day.end}
            />
          ))}
    </Widget.Charts>
  );
}
