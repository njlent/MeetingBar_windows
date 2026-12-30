using System;
using System.Collections.Generic;
using System.Linq;
using System.Reflection;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using MeetingBar.Windows.Models;
using MeetingBar.Windows.ViewModels;
using MeetingBar.Windows.Views;
using static MeetingBar.Localization.Localizer;

namespace MeetingBar.Windows.Services
{
    /// <summary>
    /// Runs launcher requests and describes what the taskbar widget and popup show. Texts such as countdowns and day
    /// names are sent ready to display, so a launcher follows MeetingBar's language, clock and privacy settings.
    /// Call it on the UI thread.
    /// </summary>
    public sealed class LauncherBridge
    {
        // Enough to fill the largest Raycast widget when no meeting is left in the days the popup shows.
        internal const int MinimumUpcoming = 12;

        private readonly MainViewModel _main;
        private readonly CalendarSyncService _sync;
        private readonly SettingsService _settings;
        private readonly Action<string> _execute;
        private readonly JavaScriptSerializer _json = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };

        /// <param name="execute">Runs the commands that MeetingBar.exe also accepts as arguments.</param>
        public LauncherBridge(MainViewModel main, CalendarSyncService sync, SettingsService settings, Action<string> execute)
        {
            _main = main; _sync = sync; _settings = settings; _execute = execute;
        }

        public async Task<string> HandleAsync(string line)
        {
            Dictionary<string, object> reply;
            try
            {
                var request = _json.Deserialize<Dictionary<string, object>>(line) ?? new Dictionary<string, object>();
                var error = await RunAsync(Text(request, "command"), Text(request, "eventId"), Text(request, "url"));
                reply = error == null
                    ? new Dictionary<string, object> { ["ok"] = true, ["state"] = State(request.TryGetValue("full", out var full) && Equals(full, true)) }
                    : new Dictionary<string, object> { ["ok"] = false, ["error"] = error };
            }
            catch (Exception error)
            {
                AppLog.Error("Launcher", error);
                reply = new Dictionary<string, object> { ["ok"] = false, ["error"] = "failed", ["message"] = error.Message };
            }
            return _json.Serialize(reply);
        }

        private static string Text(Dictionary<string, object> request, string key) =>
            request.TryGetValue(key, out var value) ? value as string : null;

        /// <summary>Returns null on success, otherwise a code the launcher turns into a message.</summary>
        private async Task<string> RunAsync(string command, string eventId, string url)
        {
            switch (command)
            {
                case "state": return null;
                case "refresh": await _sync.RefreshAsync(); return null;
                case "join":
                    var meeting = eventId == null ? _main.NextEvent : Find(eventId);
                    if (meeting == null) return eventId == null ? "no-meeting" : "gone";
                    if (!meeting.CanJoin) return "no-link";
                    _main.JoinCommand.Execute(meeting);
                    return null;
                case "open-event": return RunOnEvent(_main.OpenEventCommand, eventId);
                case "open-map": return RunOnEvent(_main.OpenMapCommand, eventId);
                case "dismiss": return RunOnEvent(_main.DismissEventCommand, eventId);
                case "restore": return RunOnEvent(_main.RestoreEventCommand, eventId);
                case "open-bookmark":
                    // Only bookmarks saved in MeetingBar open, not any address a client sends.
                    var bookmark = _settings.Current.Bookmarks.FirstOrDefault(x => x.Url == url);
                    if (bookmark == null) return "gone";
                    _main.OpenBookmarkCommand.Execute(bookmark);
                    return null;
                case "sign-in": _main.ReconnectGoogleCommand.Execute(null); return null;
                case "create":
                    if (string.IsNullOrWhiteSpace(_settings.Current.CreateMeetingUrl)) return "no-create-url";
                    _execute(command);
                    return null;
                case "calendar":
                    if (!_main.CanOpenCalendar) return "unavailable";
                    _execute(command);
                    return null;
                case "popup": case "settings": case "quit": _execute(command); return null;
                default: return "unknown-command";
            }
        }

        private string RunOnEvent(System.Windows.Input.ICommand command, string eventId)
        {
            var item = Find(eventId);
            if (item == null) return "gone";
            if (!command.CanExecute(item)) return "unavailable";
            command.Execute(item);
            return null;
        }

        private CalendarEvent Find(string eventId) =>
            _sync.TimelineEvents.Concat(_sync.UpcomingEvents).FirstOrDefault(x => x.Id == eventId);

        private Dictionary<string, object> State(bool full)
        {
            var settings = _settings.Current;
            var next = _main.NextEvent;
            var now = DateTime.Now;
            var timeline = EventWindowPolicy.TimelineRange(settings.PastMeetingHours, settings.FutureMeetingHours,
                settings.IncludePastDay, settings.IncludeNextDay, settings.TimelinePastDays, settings.TimelineFutureDays, now);
            var assembly = Assembly.GetExecutingAssembly();
            return new Dictionary<string, object>
            {
                ["version"] = assembly.GetName().Version.ToString(3),
                ["executable"] = assembly.Location,
                ["isLoading"] = _main.IsLoading,
                ["status"] = _main.StatusText,
                ["isSignInExpired"] = _main.IsSignInExpired,
                ["use24HourClock"] = settings.Use24HourClock,
                ["canCreate"] = !string.IsNullOrWhiteSpace(settings.CreateMeetingUrl),
                ["canOpenCalendar"] = _main.CanOpenCalendar,
                ["nextEventId"] = next?.Id,
                ["widget"] = new Dictionary<string, object>
                {
                    ["header"] = _main.Header,
                    // The tooltip holds the complete title and is null while titles are kept private.
                    ["title"] = _main.WidgetToolTip ?? _main.WidgetTitle,
                    ["time"] = _main.WidgetTime,
                    ["details"] = _main.NextMeta,
                    ["color"] = _main.WidgetEventColor,
                    ["showIcon"] = settings.ShowServiceIcon,
                    ["isHighlighted"] = WidgetHighlightPolicy.ShouldHighlight(next, settings, now)
                },
                ["timeline"] = new Dictionary<string, object>
                {
                    ["start"] = Milliseconds(timeline.Item1),
                    ["end"] = Milliseconds(timeline.Item2),
                    ["day"] = T("TODAY"),
                    ["date"] = settings.ShowTimelineDate ? CalendarEvent.FormatDate(now, settings.TimelineDateFormat) : null
                },
                ["events"] = SelectEvents(_sync.TimelineEvents, _sync.UpcomingEvents, full).Select(x => Describe(x, full)).ToList(),
                ["bookmarks"] = settings.Bookmarks.Select(x => new Dictionary<string, object>
                {
                    ["name"] = x.Name, ["url"] = x.Url,
                    ["serviceIcon"] = MeetingServiceIconConverter.IconName(MeetingLinkDetector.DetectText(x.Url)?.Service)
                }).ToList()
            };
        }

        /// <summary>
        /// The days shown in the popup plus the days of the next meetings after them. Days are never cut off, because
        /// a launcher may draw a whole day. <paramref name="full"/> adds every meeting MeetingBar knows about, so all
        /// of them can be searched.
        /// </summary>
        internal static IReadOnlyList<CalendarEvent> SelectEvents(IReadOnlyList<CalendarEvent> timeline, IReadOnlyList<CalendarEvent> upcoming, bool full)
        {
            var lastDay = full || upcoming.Count <= MinimumUpcoming ? DateTime.MaxValue : upcoming[MinimumUpcoming - 1].Start.Date;
            return timeline.Concat(upcoming.Where(x => x.Start.Date <= lastDay)).Distinct().OrderBy(x => x.Start).ThenBy(x => x.End).ToList();
        }

        private static long Milliseconds(DateTime time) => new DateTimeOffset(time).ToUnixTimeMilliseconds();

        private Dictionary<string, object> Describe(CalendarEvent item, bool full)
        {
            var description = new Dictionary<string, object>
            {
                ["id"] = item.Id,
                ["title"] = string.IsNullOrWhiteSpace(item.Title) ? T("Untitled event") : item.Title,
                ["start"] = Milliseconds(item.Start),
                ["end"] = Milliseconds(item.End),
                // A meeting that began on an earlier day and still runs belongs to today.
                ["day"] = item.IsCurrent ? T("TODAY") : item.DayLabel,
                ["time"] = item.TimeRange,
                ["startTime"] = item.IsAllDay ? item.TimeRange : item.StartTimeText,
                ["countdown"] = item.IsCurrent && _settings.Current.ShowOngoingTimeRemaining ? item.Remaining : item.DetailedCountdown,
                ["isAllDay"] = item.IsAllDay,
                ["isCurrent"] = item.IsCurrent,
                ["isPast"] = item.IsPast,
                ["isDismissed"] = item.IsDismissed,
                ["isTentative"] = item.IsTentative,
                ["isDeclined"] = item.IsDeclined,
                ["color"] = item.CalendarColor,
                ["calendar"] = item.CalendarDisplayName,
                ["location"] = item.Location,
                ["service"] = item.MeetingService,
                ["serviceIcon"] = MeetingServiceIconConverter.IconName(item.MeetingService),
                ["meetingUrl"] = item.CanJoin ? item.MeetingUrl : null,
                ["canOpen"] = _main.OpenEventCommand.CanExecute(item),
                ["canOpenMap"] = _main.OpenMapCommand.CanExecute(item)
            };
            if (full)
            {
                description["organizer"] = item.Organizer;
                description["notes"] = item.DetailsNotes;
            }
            return description;
        }
    }
}
