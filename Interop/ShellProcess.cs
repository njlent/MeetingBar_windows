using System;
using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.Principal;
using System.Text;
using MeetingBar.Windows.Services;

namespace MeetingBar.Windows.Interop
{
    /// <summary>
    /// Makes MeetingBar a child of the Windows shell, whoever started it. Some tools end a program together with
    /// everything it started, so MeetingBar would otherwise disappear along with a launcher such as Raycast. Git Bash's
    /// kill and timeout even do that to programs that only seem related, because Windows reuses the ids of ended
    /// processes (https://github.com/git-for-windows/git/issues/6435).
    /// </summary>
    internal static class ShellProcess
    {
        // Set for the restarted copy, so that MeetingBar never restarts more than once.
        private const string RestartedVariable = "MEETINGBAR_RESTARTED";
        private const uint ProcessCreateProcess = 0x0080, ProcessQueryLimitedInformation = 0x1000;
        private const uint ExtendedStartupInfoPresent = 0x00080000, CreateNoWindow = 0x08000000;
        private static readonly IntPtr ParentProcessAttribute = new IntPtr(0x00020000);

        // Windows doesn't reuse the id of a process while a handle to it is open. Never closed on purpose: even after the
        // shell crashed, no other process can then look like the one that started MeetingBar.
        private static IntPtr _shell;

        /// <summary>The process of the taskbar and desktop, or 0 when there is none.</summary>
        public static int Id
        {
            get
            {
                var window = GetShellWindow();
                if (window == IntPtr.Zero) return 0;
                NativeMethods.GetWindowThreadProcessId(window, out var id);
                return (int)id;
            }
        }

        /// <summary>
        /// Starts MeetingBar again as a child of the shell. Returns false when it already is one, or when that isn't
        /// possible; then this copy should simply go on.
        /// </summary>
        public static bool Restart(string[] arguments)
        {
            var wasRestarted = Environment.GetEnvironmentVariable(RestartedVariable) != null;
            Environment.SetEnvironmentVariable(RestartedVariable, null);
            try
            {
                var shell = Id;
                if (shell == 0) return false;
                using (var current = Process.GetCurrentProcess())
                    if (ParentId(current.Handle) == shell)
                    {
                        _shell = OpenProcess(ProcessQueryLimitedInformation, false, shell);
                        return false;
                    }
                // The shell would start it without administrator rights, or without the debugger.
                if (wasRestarted || Debugger.IsAttached || IsElevated) return false;

                Environment.SetEnvironmentVariable(RestartedVariable, "1");
                var id = Start(Assembly.GetExecutingAssembly().Location, string.Join(" ", arguments.Select(x => "\"" + x + "\"")));
                AllowSetForegroundWindow(id);
                return true;
            }
            catch (Exception error)
            {
                Environment.SetEnvironmentVariable(RestartedVariable, null);
                AppLog.Error("Restart as a child of the shell", error);
                return false;
            }
        }

        /// <summary>Starts a program as if the shell had done it, and returns its process id.</summary>
        public static int Start(string file, string arguments)
        {
            var shell = OpenProcess(ProcessCreateProcess, false, Id);
            if (shell == IntPtr.Zero) throw new Win32Exception();
            var size = IntPtr.Zero;
            InitializeProcThreadAttributeList(IntPtr.Zero, 1, 0, ref size);
            var attributes = Marshal.AllocHGlobal(size);
            var parent = GCHandle.Alloc(shell, GCHandleType.Pinned);
            var initialized = false;
            try
            {
                initialized = InitializeProcThreadAttributeList(attributes, 1, 0, ref size);
                if (!initialized || !UpdateProcThreadAttribute(attributes, 0, ParentProcessAttribute, parent.AddrOfPinnedObject(), new IntPtr(IntPtr.Size), IntPtr.Zero, IntPtr.Zero))
                    throw new Win32Exception();
                var startup = new STARTUPINFOEX { Attributes = attributes };
                startup.Info.Size = Marshal.SizeOf(typeof(STARTUPINFOEX));
                var commandLine = new StringBuilder("\"" + file + "\" " + arguments);
                if (!CreateProcess(file, commandLine, IntPtr.Zero, IntPtr.Zero, false, ExtendedStartupInfoPresent | CreateNoWindow, IntPtr.Zero, Path.GetDirectoryName(file), ref startup, out var started))
                    throw new Win32Exception();
                CloseHandle(started.Thread);
                CloseHandle(started.Process);
                return started.ProcessId;
            }
            finally
            {
                if (initialized) DeleteProcThreadAttributeList(attributes);
                Marshal.FreeHGlobal(attributes);
                parent.Free();
                CloseHandle(shell);
            }
        }

        public static int ParentId(IntPtr process)
        {
            var status = NtQueryInformationProcess(process, 0, out var information, Marshal.SizeOf(typeof(PROCESS_BASIC_INFORMATION)), out _);
            if (status != 0) throw new Win32Exception(status);
            return information.ParentProcessId.ToInt32();
        }

        private static bool IsElevated
        {
            get { using (var user = WindowsIdentity.GetCurrent()) return new WindowsPrincipal(user).IsInRole(WindowsBuiltInRole.Administrator); }
        }

        [DllImport("user32.dll")] private static extern IntPtr GetShellWindow();
        [DllImport("user32.dll")] private static extern bool AllowSetForegroundWindow(int processId);
        [DllImport("ntdll.dll")] private static extern int NtQueryInformationProcess(IntPtr process, int informationClass, out PROCESS_BASIC_INFORMATION information, int size, out int returned);
        [DllImport("kernel32.dll", SetLastError = true)] private static extern IntPtr OpenProcess(uint access, bool inheritHandle, int processId);
        [DllImport("kernel32.dll")] private static extern bool CloseHandle(IntPtr handle);
        [DllImport("kernel32.dll", SetLastError = true)] private static extern bool InitializeProcThreadAttributeList(IntPtr list, int count, int flags, ref IntPtr size);
        [DllImport("kernel32.dll", SetLastError = true)] private static extern bool UpdateProcThreadAttribute(IntPtr list, uint flags, IntPtr attribute, IntPtr value, IntPtr size, IntPtr previousValue, IntPtr returnSize);
        [DllImport("kernel32.dll")] private static extern void DeleteProcThreadAttributeList(IntPtr list);
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true, EntryPoint = "CreateProcessW")]
        private static extern bool CreateProcess(string application, StringBuilder commandLine, IntPtr processAttributes, IntPtr threadAttributes, bool inheritHandles, uint flags, IntPtr environment, string directory, ref STARTUPINFOEX startup, out PROCESS_INFORMATION information);

        [StructLayout(LayoutKind.Sequential)]
        private struct PROCESS_BASIC_INFORMATION { public IntPtr ExitStatus, PebBaseAddress, AffinityMask, BasePriority, ProcessId, ParentProcessId; }
        [StructLayout(LayoutKind.Sequential)]
        private struct PROCESS_INFORMATION { public IntPtr Process, Thread; public int ProcessId, ThreadId; }
        [StructLayout(LayoutKind.Sequential)]
        private struct STARTUPINFO
        {
            public int Size; public IntPtr Reserved, Desktop, Title; public int X, Y, Width, Height, CharsWide, CharsHigh, FillAttribute, Flags;
            public short ShowWindow, Reserved2Size; public IntPtr Reserved2, StandardInput, StandardOutput, StandardError;
        }
        [StructLayout(LayoutKind.Sequential)]
        private struct STARTUPINFOEX { public STARTUPINFO Info; public IntPtr Attributes; }
    }
}
