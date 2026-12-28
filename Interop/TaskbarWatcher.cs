using System;
using System.Windows.Threading;

namespace MeetingBar.Windows.Interop
{
    /// <summary>Reports when the taskbar is raised or another window becomes active, because Windows then draws the taskbar over the widget.</summary>
    internal sealed class TaskbarWatcher : IDisposable
    {
        private readonly NativeMethods.WinEventCallback _callback; // Windows calls this, so it has to stay referenced.
        private readonly Dispatcher _dispatcher = Dispatcher.CurrentDispatcher;
        private readonly Action _changed;
        private readonly IntPtr _foregroundHook;
        private IntPtr _taskbarHook;
        private uint _taskbarProcess;
        private bool _queued, _disposed;

        public TaskbarWatcher(Action changed)
        {
            _changed = changed;
            _callback = (hook, eventType, window, objectId, childId, thread, time) => Queue();
            _foregroundHook = Hook(NativeMethods.EventSystemForeground, 0);
            FollowTaskbar();
        }

        /// <summary>Watches the current taskbar process, which changes when Explorer restarts.</summary>
        public void FollowTaskbar()
        {
            uint process;
            NativeMethods.GetWindowThreadProcessId(NativeMethods.FindWindow("Shell_TrayWnd", null), out process);
            if (process == _taskbarProcess) return;
            Unhook(_taskbarHook);
            _taskbarProcess = process;
            // Only Explorer's own changes matter. Process 0 would report those of every app.
            _taskbarHook = process == 0 ? IntPtr.Zero : Hook(NativeMethods.EventObjectReorder, process);
        }

        // One change arrives as several events, so handle them together.
        private void Queue()
        {
            if (_queued || _disposed) return;
            _queued = true;
            _dispatcher.BeginInvoke(new Action(() => { _queued = false; if (!_disposed) _changed(); }));
        }

        private IntPtr Hook(uint eventType, uint process) =>
            NativeMethods.SetWinEventHook(eventType, eventType, IntPtr.Zero, _callback, process, 0, NativeMethods.WinEventSkipOwnProcess);

        private static void Unhook(IntPtr hook) { if (hook != IntPtr.Zero) NativeMethods.UnhookWinEvent(hook); }

        public void Dispose()
        {
            _disposed = true;
            Unhook(_foregroundHook);
            Unhook(_taskbarHook);
        }
    }
}
