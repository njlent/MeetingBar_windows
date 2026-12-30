import { Action, ActionPanel, Color, Icon, launchCommand, LaunchType, Widget } from "@raycast/api";
import { emptyText, GeneralActions, nothingPlanned, RepairActions } from "../lib/actions";
import { nextEvent } from "../lib/state";
import { chartPoints } from "../lib/timeline";
import { useMeetingBar } from "../lib/use-meetingbar";

/** The popup's timeline: hours along the bottom, a block for every meeting, and a line for the current time. */
export default function DayTimeline() {
  const bar = useMeetingBar();
  const { state } = bar;

  return (
    <Widget.Charts
      isLoading={bar.isLoading}
      actions={
        <ActionPanel>
          <RepairActions bar={bar} />
          {bar.isRunning && (
            <Action
              title="Open Overview"
              icon={Icon.Eye}
              onAction={() => launchCommand({ name: "overview", type: LaunchType.UserInitiated })}
            />
          )}
          <GeneralActions bar={bar} openAgenda />
        </ActionPanel>
      }
    >
      <Widget.EmptyState {...emptyText(bar, nothingPlanned(state))} />
      {state && !state.isLoading && (
        <Widget.Charts.Item
          title={state.timeline.day}
          accessories={[
            ...(state.widget.time
              ? [
                  {
                    text: {
                      value: state.widget.time,
                      color: state.widget.isHighlighted ? state.widget.color : Color.PrimaryText,
                    },
                  },
                ]
              : []),
            ...(state.timeline.date ? [{ text: state.timeline.date }] : []),
          ]}
          color={nextEvent(state)?.color}
          points={chartPoints(state, Date.now())}
          min={0}
          max={1}
          start={state.timeline.start}
          end={state.timeline.end}
        />
      )}
    </Widget.Charts>
  );
}
