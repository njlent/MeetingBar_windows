import { ActionPanel, Detail, environment, getPreferenceValues } from "@raycast/api";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { calendarIcon, emptyText, EventActions, GeneralActions, nothingPlanned, RepairActions } from "./lib/actions";
import { drawOverview } from "./lib/overview-image";
import { nextEvent, remainingEvents } from "./lib/state";
import { useMeetingBar } from "./lib/use-meetingbar";

const minute = 60_000;

/** The popup inside Raycast. Only a picture can hold its timeline, so the meetings are reached through the actions. */
export default function Overview() {
  const bar = useMeetingBar();
  const { state } = bar;
  const next = nextEvent(state);
  const others = state
    ? remainingEvents(state)
        .filter((event) => event !== next)
        .slice(0, 12)
    : [];

  return (
    <Detail
      isLoading={bar.isLoading || state?.isLoading}
      navigationTitle="Meeting Overview"
      markdown={markdown()}
      actions={
        <ActionPanel>
          <RepairActions bar={bar} />
          {next && <EventActions bar={bar} event={next} />}
          {others.length > 0 && (
            <ActionPanel.Section title="Other Meetings">
              {others.map((event) => (
                <ActionPanel.Submenu key={event.id} title={event.title} icon={calendarIcon(event)}>
                  <EventActions bar={bar} event={event} />
                </ActionPanel.Submenu>
              ))}
            </ActionPanel.Section>
          )}
          <GeneralActions bar={bar} openAgenda />
        </ActionPanel>
      }
    />
  );

  function markdown(): string | undefined {
    if (bar.isLoading) return undefined;
    if (!state) {
      const { title, subtitle } = emptyText(bar, nothingPlanned(state));
      return `# ${title}\n\n${subtitle ?? ""}`;
    }
    const svg = drawOverview(state, {
      // To the minute, so the picture is only replaced when it looks different.
      now: Math.floor(Date.now() / minute) * minute,
      appearance: environment.appearance,
      showPast: getPreferenceValues<{ showPast?: boolean }>().showPast,
      serviceIcon,
    });
    // Kept in memory instead of a file: the picture shows the user's calendar.
    return `![Timeline and upcoming meetings](data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")})`;
  }
}

const icons = new Map<string, string | undefined>();

function serviceIcon(name: string): string | undefined {
  if (!icons.has(name)) {
    try {
      const png = readFileSync(join(environment.assetsPath, "services", `${name}.png`));
      icons.set(name, `data:image/png;base64,${png.toString("base64")}`);
    } catch {
      icons.set(name, undefined);
    }
  }
  return icons.get(name);
}
