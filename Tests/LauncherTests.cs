using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.Pipes;
using System.Linq;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows;
using MeetingBar.Windows.Interop;
using MeetingBar.Windows.Models;
using MeetingBar.Windows.Services;
using MeetingBar.Windows.ViewModels;
using static MeetingBar.Tests.Program;

namespace MeetingBar.Tests
{
    internal static class LauncherTests
    {
        public static void Run()
        {
            Test("launcher pipe answers several clients at once", () =>
            {
                var name = "MeetingBar.Tests." + Guid.NewGuid().ToString("N");
                using (var server = new LauncherPipeServer(name, async line => { await Task.Delay(100); return "reply to " + line; }))
                {
                    server.Start();
                    // The clients block their threads. On the thread pool they would starve the server on a PC with few cores.
                    var replies = Task.WhenAll(Enumerable.Range(0, 12).Select(i => Task.Factory.StartNew(() => Send(name, "request " + i), TaskCreationOptions.LongRunning)));
                    Equal(true, replies.Wait(TimeSpan.FromSeconds(15)));
                    for (var i = 0; i < 12; i++) Equal("reply to request " + i, replies.Result[i]);
                }
            });
            Test("launcher pipe delivers replies larger than its buffer", () =>
            {
                var name = "MeetingBar.Tests." + Guid.NewGuid().ToString("N");
                var large = new string('é', 300000);
                using (var server = new LauncherPipeServer(name, line => Task.FromResult(large)))
                {
                    server.Start();
                    Equal(large, Send(name, "x"));
                }
            });
            Test("launcher pipe is closed to other Windows users", () =>
            {
                var name = "MeetingBar.Tests." + Guid.NewGuid().ToString("N");
                using (var server = new LauncherPipeServer(name, Task.FromResult))
                {
                    server.Start();
                    using (var client = new NamedPipeClientStream(".", name, PipeDirection.InOut))
                    {
                        client.Connect(5000);
                        var rules = client.GetAccessControl().GetAccessRules(true, true, typeof(System.Security.Principal.SecurityIdentifier));
                        Equal(1, rules.Count);
                        Equal(System.Security.Principal.WindowsIdentity.GetCurrent().User, rules[0].IdentityReference);
                    }
                }
            });
            Test("MeetingBar can start as a child of the Windows shell", () =>
            {
                // Build servers can run without a taskbar and desktop.
                if (ShellProcess.Id == 0) return;
                using (var started = Process.GetProcessById(ShellProcess.Start(Path.Combine(Environment.SystemDirectory, "ping.exe"), "-n 30 127.0.0.1")))
                {
                    try { Equal(ShellProcess.Id, ShellProcess.ParentId(started.Handle)); }
                    finally { started.Kill(); }
                }
            });
            Test("launcher state mirrors the taskbar widget and lists its events", () => WithBridge((bridge, sync, settings, executed) =>
            {
                sync.InjectDebugEvent(DebugEventFactory.Create("Standup", -5, 30, "Google Meet", "#00FF00", DateTime.Now));
                sync.InjectDebugEvent(DebugEventFactory.Create("Review", 60, 30, "No meeting link", "#0000FF", DateTime.Now));
                settings.Current.Bookmarks.Add(new Bookmark { Name = "Room", Url = "https://zoom.us/j/123456789" });
                var state = State(bridge, "{\"command\":\"state\"}");
                var widget = (Dictionary<string, object>)state["widget"];
                Equal("Standup", widget["title"]); Equal("#00FF00", widget["color"]); Equal(true, widget["isHighlighted"]);
                var events = Events(state);
                Equal("Standup,Review", string.Join(",", events.Select(x => x["title"])));
                Equal(state["nextEventId"], events[0]["id"]);
                Equal("google_meet_icon", events[0]["serviceIcon"]); Equal("https://meet.google.com/debug-test", events[0]["meetingUrl"]);
                Equal(null, events[1]["meetingUrl"]);
                Equal(false, events[0].ContainsKey("notes"));
                Equal(true, Events(State(bridge, "{\"command\":\"state\",\"full\":true}"))[0].ContainsKey("notes"));
                Equal("zoom_icon", ((Dictionary<string, object>)((ArrayList)state["bookmarks"])[0])["serviceIcon"]);
            }));
            Test("launcher describes the timeline the popup draws", () => WithBridge((bridge, sync, settings, executed) =>
            {
                var now = DateTime.Now;
                settings.Current.PastMeetingHours = 2; settings.Current.FutureMeetingHours = 6;
                settings.Current.IncludePastDay = settings.Current.IncludeNextDay = true;
                sync.InjectDebugEvent(new CalendarEvent { Id = "trip", Title = "Trip", Start = now.AddDays(-2), End = now.AddDays(1) });
                var state = State(bridge, "{\"command\":\"state\"}");
                var timeline = (Dictionary<string, object>)state["timeline"];
                var minutes = (Convert.ToInt64(timeline["end"]) - Convert.ToInt64(timeline["start"])) / 60000.0;
                Equal(Math.Round((new DateTimeOffset(now.AddHours(6)) - new DateTimeOffset(now.AddHours(-2))).TotalMinutes), Math.Round(minutes));
                Equal(CalendarEvent.FormatDate(now, settings.Current.TimelineDateFormat), timeline["date"]);
                Equal(timeline["day"], Events(state)[0]["day"]);
                settings.Current.ShowTimelineDate = false;
                Equal(null, ((Dictionary<string, object>)State(bridge, "{\"command\":\"state\"}")["timeline"])["date"]);
            }));
            Test("launcher widget title stays private when the taskbar title is", () => WithBridge((bridge, sync, settings, executed) =>
            {
                sync.InjectDebugEvent(DebugEventFactory.Create("Salary talk", 5, 30, "Google Meet", "#00FF00", DateTime.Now));
                settings.Current.TitleMode = TitleMode.Generic;
                Equal("Meeting", ((Dictionary<string, object>)State(bridge, "{\"command\":\"state\"}")["widget"])["title"]);
            }));
            Test("launcher dismisses and restores events", () => WithBridge((bridge, sync, settings, executed) =>
            {
                var item = DebugEventFactory.Create("Standup", 5, 30, "Google Meet", "#00FF00", DateTime.Now);
                sync.InjectDebugEvent(item);
                var dismissed = State(bridge, "{\"command\":\"dismiss\",\"eventId\":\"" + item.Id + "\"}");
                Equal(null, dismissed["nextEventId"]); Equal(true, Events(dismissed)[0]["isDismissed"]);
                Equal("unavailable", Error(bridge, "{\"command\":\"dismiss\",\"eventId\":\"" + item.Id + "\"}"));
                Equal(item.Id, State(bridge, "{\"command\":\"restore\",\"eventId\":\"" + item.Id + "\"}")["nextEventId"]);
            }));
            Test("launcher requests that cannot run say why", () => WithBridge((bridge, sync, settings, executed) =>
            {
                Equal("no-meeting", Error(bridge, "{\"command\":\"join\"}"));
                Equal("gone", Error(bridge, "{\"command\":\"join\",\"eventId\":\"missing\"}"));
                Equal("gone", Error(bridge, "{\"command\":\"open-event\"}"));
                Equal("gone", Error(bridge, "{\"command\":\"open-bookmark\",\"url\":\"file:///C:/Windows/notepad.exe\"}"));
                sync.InjectDebugEvent(DebugEventFactory.Create("Review", 5, 30, "No meeting link", "#0000FF", DateTime.Now));
                Equal("no-link", Error(bridge, "{\"command\":\"join\"}"));
                settings.Current.CreateMeetingUrl = "";
                Equal("no-create-url", Error(bridge, "{\"command\":\"create\"}"));
                Equal("unknown-command", Error(bridge, "{\"command\":\"reload\"}"));
                Equal("unknown-command", Error(bridge, "{}"));
                Equal("failed", Error(bridge, "not json"));
                Equal(0, executed.Count);
            }));
            Test("launcher forwards window commands to MeetingBar", () => WithBridge((bridge, sync, settings, executed) =>
            {
                foreach (var command in new[] { "popup", "settings", "create", "calendar", "quit" }) State(bridge, "{\"command\":\"" + command + "\"}");
                Equal("popup,settings,create,calendar,quit", string.Join(",", executed));
            }));
            Test("launcher events cover the popup days and the next meetings without duplicates", () =>
            {
                var today = Enumerable.Range(0, 3).Select(i => new CalendarEvent { Id = "t" + i, Start = DateTime.Today.AddHours(i), End = DateTime.Today.AddHours(i + 1) }).ToList();
                var later = Enumerable.Range(0, 20).Select(i => new CalendarEvent { Id = "l" + i, Start = DateTime.Today.AddDays(i + 2), End = DateTime.Today.AddDays(i + 2).AddHours(1) }).ToList();
                var upcoming = today.Skip(1).Concat(later).ToList();
                Equal(1 + LauncherBridge.MinimumUpcoming, LauncherBridge.SelectEvents(today, upcoming, false).Count);
                Equal(23, LauncherBridge.SelectEvents(today, upcoming, true).Count);
                Equal("t0", LauncherBridge.SelectEvents(today, upcoming, true)[0].Id);
                // The twelfth meeting falls in the middle of a day; the rest of that day comes along.
                var busy = Enumerable.Range(0, 30).Select(i => new CalendarEvent { Id = "b" + i, Start = DateTime.Today.AddDays(1 + i / 5).AddHours(9 + i % 5), End = DateTime.Today.AddDays(1 + i / 5).AddHours(10 + i % 5) }).ToList();
                Equal(15, LauncherBridge.SelectEvents(new List<CalendarEvent>(), busy, false).Count);
            });
        }

        private static string Send(string name, string request)
        {
            using (var client = new NamedPipeClientStream(".", name, PipeDirection.InOut))
            {
                client.Connect(5000);
                var writer = new StreamWriter(client) { AutoFlush = true };
                writer.WriteLine(request);
                return new StreamReader(client).ReadLine();
            }
        }

        private static void WithBridge(Action<LauncherBridge, CalendarSyncService, SettingsService, List<string>> test)
        {
            // The view model reports changes through the application's dispatcher.
            if (Application.Current == null) new Application();
            var folder = Path.Combine(Path.GetTempPath(), "MeetingBar.Tests." + Guid.NewGuid().ToString("N"));
            try
            {
                var settings = new SettingsService(folder);
                using (var sync = new CalendarSyncService(settings))
                using (var main = new MainViewModel(sync, settings, new MeetingOpener(settings)))
                {
                    var executed = new List<string>();
                    test(new LauncherBridge(main, sync, settings, executed.Add), sync, settings, executed);
                }
            }
            finally { Directory.Delete(folder, true); }
        }

        private static Dictionary<string, object> Reply(LauncherBridge bridge, string request) =>
            new JavaScriptSerializer().Deserialize<Dictionary<string, object>>(bridge.HandleAsync(request).GetAwaiter().GetResult());
        private static string Error(LauncherBridge bridge, string request) => (string)Reply(bridge, request)["error"];
        private static Dictionary<string, object> State(LauncherBridge bridge, string request)
        {
            var reply = Reply(bridge, request);
            if (!Equals(reply["ok"], true)) throw new Exception("request failed: " + reply["error"]);
            return (Dictionary<string, object>)reply["state"];
        }
        private static List<Dictionary<string, object>> Events(Dictionary<string, object> state) =>
            ((ArrayList)state["events"]).Cast<Dictionary<string, object>>().ToList();
    }
}
