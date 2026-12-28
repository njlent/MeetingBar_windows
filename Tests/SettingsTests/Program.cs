using System.Text.Json;
using System.Text.Json.Nodes;
using MeetingBar.SettingsApp;

var failed = 0;

Test("saving keeps settings that MeetingBar changed while Settings was open", () =>
{
    const string baseline = """{"WidgetWidth":500,"DismissedEventIds":[],"Language":""}""";
    const string edited = """{"WidgetWidth":380,"DismissedEventIds":[],"Language":""}""";
    const string current = """{"WidgetWidth":500,"DismissedEventIds":["event-1"],"Language":"","AddedByNewerVersion":true}""";
    var merged = JsonNode.Parse(SettingsStore.MergeChanges(baseline, edited, current))!;
    Expect((double)merged["WidgetWidth"]! == 380, "the edited width is saved");
    Expect(merged["DismissedEventIds"]!.AsArray().Count == 1, "the dismissed event is kept");
    Expect((bool)merged["AddedByNewerVersion"]!, "settings unknown to this window are kept");
});

Test("an edit wins over a change made to the same setting meanwhile", () =>
{
    const string baseline = """{"Language":""}""";
    const string edited = """{"Language":"de"}""";
    const string current = """{"Language":"fr"}""";
    var merged = JsonNode.Parse(SettingsStore.MergeChanges(baseline, edited, current))!;
    Expect((string)merged["Language"]! == "de", "the edited language is saved");
});

Test("a missing or unreadable settings file is replaced by the edited settings", () =>
{
    const string edited = """{"WidgetWidth":380}""";
    Expect(SettingsStore.MergeChanges("{}", edited, null) == edited, "a missing file is written in full");
    Expect(SettingsStore.MergeChanges("{}", edited, "not json") == edited, "an unreadable file is written in full");
    Expect(SettingsStore.MergeChanges(null, edited, "{}") == edited, "settings that were never loaded are written in full");
});

Test("settings survive being written and read back", () =>
{
    var settings = new AppSettings { WidgetMode = WidgetMode.TaskbarLeft, WidgetWidth = 380.5, Language = "de", NotificationMinutesBefore = [10, 0] };
    settings.CalendarSources.Add(CalendarSourceSettings.Create(CalendarProviderKind.Google, "Work"));
    settings.Bookmarks.Add(new Bookmark { Name = "Büro", Url = "https://example.com" });
    var json = JsonSerializer.Serialize(settings, SettingsJson.Default.AppSettings);
    Expect((int)JsonNode.Parse(json)!["WidgetMode"]! == 2, "choices are stored as the numbers MeetingBar reads");
    var read = JsonSerializer.Deserialize(json, SettingsJson.Default.AppSettings)!;
    Expect(JsonSerializer.Serialize(read, SettingsJson.Default.AppSettings) == json, "nothing is lost");
    Expect(read.CalendarSources.Single().Provider == CalendarProviderKind.Google && read.Bookmarks.Single().Name == "Büro", "nested values are read");
    Expect(JsonSerializer.Deserialize("""{"widgetwidth":1}""", SettingsJson.Default.AppSettings)! is { WidgetWidth: 1, RefreshMinutes: 3 }, "missing settings keep their defaults");
});

Test("color codes are read the way the widget reads them", () =>
{
    Expect(HexColor.TryParse(" #1a2B3c ", out var red, out var green, out var blue) && (red, green, blue) == (0x1A, 0x2B, 0x3C), "#RRGGBB is read");
    Expect(HexColor.Format(red, green, blue) == "#1A2B3C", "a picked color is written as #RRGGBB");
    Expect(HexColor.TryParse("#fa0", out red, out green, out blue) && (red, green, blue) == (0xFF, 0xAA, 0x00), "#RGB is read");
    Expect(HexColor.TryParse("#80102030", out red, out green, out blue) && (red, green, blue) == (0x10, 0x20, 0x30), "the opacity in #AARRGGBB is skipped");
    foreach (var invalid in new[] { null, "", "#", "202020", "#12345", "#GG0000", "#+12345", "red" })
        Expect(!HexColor.TryParse(invalid, out _, out _, out _), $"'{invalid}' is rejected");
});

Environment.ExitCode = failed == 0 ? 0 : 1;

void Test(string name, Action action)
{
    try { action(); Console.WriteLine("PASS " + name); }
    catch (Exception error) { failed++; Console.WriteLine("FAIL " + name + ": " + error.Message); }
}

static void Expect(bool condition, string message)
{
    if (!condition) throw new Exception("expected " + message);
}
