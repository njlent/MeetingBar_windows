using System.Globalization;

namespace MeetingBar.SettingsApp;

/// <summary>Reads the color codes MeetingBar accepts (#RGB, #RRGGBB, and #AARRGGBB) and writes #RRGGBB.</summary>
internal static class HexColor
{
    public static bool TryParse(string? text, out byte red, out byte green, out byte blue)
    {
        red = green = blue = 0;
        var code = (text ?? "").Trim();
        if (!code.StartsWith('#')) return false;
        var hex = code[1..];
        if (hex.Length == 3) hex = string.Concat(hex.Select(digit => new string(digit, 2)));
        if (hex.Length is not (6 or 8) || !uint.TryParse(hex, NumberStyles.AllowHexSpecifier, CultureInfo.InvariantCulture, out var value)) return false;
        red = (byte)(value >> 16);
        green = (byte)(value >> 8);
        blue = (byte)value;
        return true;
    }

    public static string Format(byte red, byte green, byte blue) => $"#{red:X2}{green:X2}{blue:X2}";
}
