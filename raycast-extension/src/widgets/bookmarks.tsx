import { Action, ActionPanel, closeMainWindow, Icon, Widget } from "@raycast/api";
import { emptyText, GeneralActions, RepairActions, serviceIcon } from "../lib/actions";
import { useMeetingBar } from "../lib/use-meetingbar";

export default function Bookmarks() {
  const bar = useMeetingBar({ every: 30_000 });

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
      <Widget.EmptyState
        {...emptyText(bar, { title: "No bookmarks", subtitle: "Add recurring rooms in MeetingBar Settings" })}
      />
      {bar.state?.bookmarks.slice(0, 12).map((bookmark) => (
        <Widget.List.Item
          key={bookmark.url}
          id={bookmark.url}
          title={bookmark.name || bookmark.url}
          icon={bookmark.serviceIcon ? serviceIcon(bookmark.serviceIcon) : Icon.Bookmark}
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
              <GeneralActions bar={bar} openAgenda />
            </ActionPanel>
          }
        />
      ))}
    </Widget.List>
  );
}
