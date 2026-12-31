# Raycast for Windows

There are two ways to use MeetingBar from Raycast:

- The **MeetingBar extension** adds widgets, a searchable agenda, and commands that tell you when something did not work. It needs [Node.js](https://nodejs.org) 22.22.2 or newer once, to build it.
- The **Script Commands** in the `raycast` folder only start actions. They need nothing besides PowerShell.

## MeetingBar extension

### Install

Raycast 2.16 or newer is required for the widgets. MeetingBar must be newer than 0.1.5.

1. Download or clone the [MeetingBar repository](https://github.com/njlent/MeetingBar_windows).
2. Open a terminal in its `raycast-extension` folder and run:

   ```powershell
   npm install
   npm run dev
   ```

3. When Raycast shows the MeetingBar commands, stop the terminal with `Ctrl+C`. The extension stays installed. Repeat these steps to update it.

### Widgets

Run **Manage Widgets** in Raycast and add the ones you want. Raycast shows up to four above Root Search. Change their size with `Ctrl +` and `Ctrl -`.

| Widget | Shows | Enter |
| --- | --- | --- |
| **Next Meeting** | The same meeting, title, and time as the taskbar widget | Joins the meeting |
| **Meeting Timer** | A live countdown to the next meeting, then to the end of the current one | Joins the meeting |
| **Upcoming Meetings** | The current and next meetings. `Ctrl+1` to `Ctrl+9` join them directly | Opens the agenda |
| **Day Timeline** | The popup's timeline: a tick for every hour, a block for every meeting, and a tall line for the current time | Opens **Meeting Overview** |
| **Meeting Bookmarks** | The recurring rooms saved in MeetingBar | Opens the agenda |

Raycast draws a widget's chart in one color, so **Day Timeline** uses the calendar color of the current or next meeting. **Meeting Overview** shows the timeline in all colors.

Press `Ctrl+K` on a widget for the other actions, such as opening the event in your calendar, copying its link, or dismissing it. A meeting without a link opens in your calendar instead of joining.

The widgets use MeetingBar's language, clock format, calendar colors, event filters, highlighting, and end-of-day message. An expired Google sign-in shows in **Next Meeting** with a **Sign in Again** action, like in the taskbar.

**Next Meeting** and **Meeting Timer** also follow Settings > Widget for titles, so generic or hidden titles stay private there. **Upcoming Meetings** always shows full titles, like the popup. Raycast saves the last card of each widget on this PC.

### Commands

- **Agenda** lists the current or next meeting first, then the others of the next 30 days and your bookmarks. Search by title, calendar, organizer, or location. `Ctrl+Shift+I` shows the details and notes.
- **Meeting Overview** looks like the MeetingBar popup: the timeline, the current or next meeting, and what follows. Enter joins, and `Ctrl+K` lists the other meetings with their own actions.
- **Join Next Meeting**, **Create Meeting**, **Open Calendar**, **Open MeetingBar**, **Refresh Calendars**, **MeetingBar Settings**, and **Quit MeetingBar** do the same as in MeetingBar.

Both leave out meetings that are over. Turn on **Show past meetings** in the extension's settings to see them too.

If MeetingBar is not running, the commands start it and wait for its calendars before they continue. They use the copy that ran last. To use another one, choose it under **MeetingBar.exe** in the extension's settings.

The extension talks to MeetingBar through a named pipe on this PC that only your Windows account can open. It does not connect to your calendars or the internet itself.

## Script Commands

1. Extract the complete MeetingBar portable archive to a permanent location. Keep `MeetingBar.exe`, `Settings`, `docs`, and `raycast` together.
2. Run `MeetingBar.exe`. In **MeetingBar Settings > General**, enable **Start MeetingBar with Windows** so **Join Next Meeting** always has a loaded calendar to act on.
3. Open Raycast and go to **Raycast Settings > Script Commands**.
4. Choose **Add Script Directory** and select MeetingBar's extracted `raycast` folder.
5. Return to Raycast Root Search. The following commands now appear under the **MeetingBar** package:

   - **Open MeetingBar**
   - **Join Next Meeting**
   - **Create Meeting**
   - **Open Calendar**
   - **Refresh MeetingBar**
   - **MeetingBar Settings**
   - **Quit MeetingBar** (asks for confirmation)

To assign a global hotkey or a shorter alias, select a MeetingBar command in Raycast, press `Ctrl+K`, and choose **Configure Command**. For example, bind **Join Next Meeting** to a shortcut that does not conflict with MeetingBar's optional global `Ctrl+Alt+J` shortcut.

The scripts locate `MeetingBar.exe` relative to the imported `raycast` folder, so installation paths containing spaces work without extra quoting. If you deliberately store the scripts elsewhere, define a user environment variable named `MEETINGBAR_EXE` whose value is the full path to `MeetingBar.exe`, then restart Raycast.

## PowerShell execution policy

Raycast runs `.ps1` commands using PowerShell from `PATH`. If Raycast reports that scripts are disabled, open PowerShell as your normal user and inspect the effective policies:

```powershell
Get-ExecutionPolicy -List
```

If your machine is not managed by an organization, allow locally created scripts for only your Windows account:

```powershell
Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
```

Do not change `MachinePolicy` or `UserPolicy`; contact your administrator if either is enforced. The MeetingBar scripts are plain text and can be reviewed in the `raycast` folder.

## Alternative: Raycast Run Commands

If you do not want to enable PowerShell Script Commands, create aliases with Raycast's built-in **Create Run Command**. Use the system shell and enter the absolute executable path in double quotes, followed by one argument. For example:

```text
"C:\Tools\MeetingBar\MeetingBar.exe" --popup
"C:\Tools\MeetingBar\MeetingBar.exe" --join
"C:\Tools\MeetingBar\MeetingBar.exe" --create
"C:\Tools\MeetingBar\MeetingBar.exe" --calendar
"C:\Tools\MeetingBar\MeetingBar.exe" --refresh
"C:\Tools\MeetingBar\MeetingBar.exe" --settings
"C:\Tools\MeetingBar\MeetingBar.exe" --quit
```

Create one Run Command per action and give each a distinct alias such as `mb`, `join`, or `mbr`. Keep the quotes when the installation path contains spaces. Elevated execution is neither required nor recommended.

## Troubleshooting

- **The extension says MeetingBar isn't running although it is:** update MeetingBar. Version 0.1.5 and older cannot answer the extension.
- **Raycast disappears without a message while you use Git Bash:** Git Bash's `kill` and `timeout` can end programs that have nothing to do with the command, because Windows reuses process ids ([git-for-windows/git#6435](https://github.com/git-for-windows/git/issues/6435)). This is not caused by the extension, and starting Raycast again is all it needs. To avoid it, end programs from PowerShell with `Stop-Process -Id` instead.
- **The widgets are missing from Manage Widgets:** update Raycast to 2.16 or newer, then run `npm run dev` again.
- **A Script Command says `MeetingBar.exe was not found`:** re-extract the complete archive and select the `raycast` folder beside `MeetingBar.exe`, or set `MEETINGBAR_EXE` as described above.
- **The Join script does nothing immediately after sign-in:** launch MeetingBar first and wait for its initial calendar refresh. Enabling **Start MeetingBar with Windows** prevents this in normal use.
- **Raycast does not list the commands:** confirm that the selected Script Directory is the `raycast` folder, not the individual `.ps1` file. Remove and add the directory again after moving the portable installation.
- **The popup opens instead of the requested action:** update MeetingBar from the same archive as the scripts; older builds may not recognize every command.

For Raycast's current behavior, see the official [Script Commands](https://manual.raycast.com/script-commands), [Run Commands](https://manual.raycast.com/run), and [aliases and hotkeys](https://manual.raycast.com/command-aliases-and-hotkeys) documentation.
