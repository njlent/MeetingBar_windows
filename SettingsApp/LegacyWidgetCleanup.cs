using Windows.Management.Deployment;

namespace MeetingBar.SettingsApp;

/// <summary>Removes the Win+W widget that versions up to 0.1.3 could register, since nothing updates it any more.</summary>
internal static class LegacyWidgetCleanup
{
    public static async Task RunAsync()
    {
        try
        {
            File.Delete(Path.Combine(SettingsStore.FolderPath, "winw-widget-state.json"));
            var manager = new PackageManager();
            foreach (var package in manager.FindPackagesForUser(string.Empty, "MeetingBar.WinWWidget").ToList())
                await manager.RemovePackageAsync(package.Id.FullName);
        }
        catch (Exception error) { SettingsLog.Write("Win+W widget cleanup: " + error.Message); }
    }
}
