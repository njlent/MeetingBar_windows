using System;
using System.IO;
using System.IO.Pipes;
using System.Security.AccessControl;
using System.Security.Principal;
using System.Text;
using System.Threading;
using System.Threading.Tasks;

namespace MeetingBar.Windows.Services
{
    /// <summary>
    /// Answers launchers such as the Raycast extension over a named pipe: one JSON line in, one JSON line out.
    /// The replies contain calendar data, so only the current Windows user can connect.
    /// </summary>
    public sealed class LauncherPipeServer : IDisposable
    {
        // Several widgets ask at the same time, so more than one client can be answered at once.
        private const int Listeners = 4;
        private static readonly TimeSpan ClientTimeout = TimeSpan.FromSeconds(5);
        private static readonly Encoding Utf8 = new UTF8Encoding(false);

        // Pipe names are shared by everyone signed in to this PC, so each user gets their own.
        public static string DefaultName => "MeetingBar.Windows.Launcher." + Environment.UserName;

        private readonly string _name;
        private readonly Func<string, Task<string>> _reply;
        private readonly CancellationTokenSource _cancellation = new CancellationTokenSource();

        public LauncherPipeServer(string name, Func<string, Task<string>> reply) { _name = name; _reply = reply; }

        public void Start()
        {
            for (var i = 0; i < Listeners; i++) _ = Task.Run(ListenAsync);
        }

        private async Task ListenAsync()
        {
            while (!_cancellation.IsCancellationRequested)
            {
                try
                {
                    using (var pipe = CreatePipe())
                    {
                        await pipe.WaitForConnectionAsync(_cancellation.Token);
                        await AnswerAsync(pipe);
                    }
                }
                catch (OperationCanceledException) { break; }
                catch { if (!_cancellation.IsCancellationRequested) await Task.Delay(250); }
            }
        }

        private NamedPipeServerStream CreatePipe()
        {
            var security = new PipeSecurity();
            security.AddAccessRule(new PipeAccessRule(WindowsIdentity.GetCurrent().User, PipeAccessRights.FullControl, AccessControlType.Allow));
            return new NamedPipeServerStream(_name, PipeDirection.InOut, Listeners, PipeTransmissionMode.Byte, PipeOptions.Asynchronous, 0, 0, security);
        }

        private async Task AnswerAsync(Stream pipe)
        {
            using (var reader = new StreamReader(pipe, Utf8, false, 1024, true))
            {
                var request = await WithTimeout(reader.ReadLineAsync());
                if (request == null) return;
                var reply = Utf8.GetBytes(await _reply(request) + "\n");
                await WithTimeout(WriteAsync(pipe, reply));
                // The client closes first, so closing here never cuts off a reply it is still reading.
                await WithTimeout(reader.ReadLineAsync());
            }
        }

        private static async Task<bool> WriteAsync(Stream pipe, byte[] bytes)
        {
            await pipe.WriteAsync(bytes, 0, bytes.Length);
            return true;
        }

        private static async Task<T> WithTimeout<T>(Task<T> task)
        {
            if (await Task.WhenAny(task, Task.Delay(ClientTimeout)) == task) return await task;
            // Closing the pipe makes the abandoned call fail; observe that so it is not logged as an app error.
            _ = task.ContinueWith(x => x.Exception, TaskContinuationOptions.OnlyOnFaulted);
            throw new TimeoutException();
        }

        public void Dispose() => _cancellation.Cancel();
    }
}
