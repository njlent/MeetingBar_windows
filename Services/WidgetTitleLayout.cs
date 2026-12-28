using System;

namespace MeetingBar.Windows.Services
{
    /// <summary>Decides when a taskbar title goes onto two lines, and how wide those lines are.</summary>
    internal static class WidgetTitleLayout
    {
        // Titles up to this width read better on one line, and wrapping them would save little space.
        public const double LongTitleWidth = 200;
        private const double MinimumTwoLineWidth = 100;

        public static bool UseTwoLines(bool enabled, double oneLineWidth, double available) =>
            enabled && oneLineWidth > Math.Min(LongTitleWidth, available);

        /// <summary>Returns the narrowest width that shows the title on two lines, or all available width when it needs more.</summary>
        public static double TwoLineWidth(double available, Func<double, int> linesAt)
        {
            var narrow = Math.Min(MinimumTwoLineWidth, available);
            if (linesAt(narrow) <= 2) return narrow;
            if (linesAt(available) > 2) return available;
            var wide = available;
            while (wide - narrow > 2)
            {
                var middle = (narrow + wide) / 2;
                if (linesAt(middle) <= 2) wide = middle; else narrow = middle;
            }
            return Math.Min(available, Math.Ceiling(wide));
        }
    }
}
