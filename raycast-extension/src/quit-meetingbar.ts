import { confirmAlert, showHUD } from "@raycast/api";
import { ClosedError, NotRunningError } from "./lib/client";
import { request, showFailure } from "./lib/meetingbar";

export default async function QuitMeetingBar() {
  const isConfirmed = await confirmAlert({
    title: "Quit MeetingBar?",
    message: "Meeting reminders stop until you start it again.",
    primaryAction: { title: "Quit" },
  });
  if (!isConfirmed) return;
  try {
    await request({ command: "quit" });
  } catch (error) {
    if (error instanceof NotRunningError) return showHUD(error.message);
    // It may be gone before its answer arrives.
    if (!(error instanceof ClosedError)) return showFailure(error);
  }
  await showHUD("MeetingBar quit");
}
