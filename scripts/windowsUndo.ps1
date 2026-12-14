# Launch Code on a private desktop without switching the input desktop.
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.ComponentModel;
using System.Runtime.InteropServices;
using System.Text;

public static class UndoDesktop {
    [DllImport("user32", CharSet=CharSet.Unicode, SetLastError=true)]
    static extern IntPtr CreateDesktop(string name, IntPtr device, IntPtr mode, uint flags, uint access, IntPtr sa);
    [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)]
    struct Startup {
        public int size;
        public string reserved, desktop, title;
        public int x, y, width, height, columns, rows, fill, flags;
        public short show, reservedSize;
        public IntPtr reservedData, stdin, stdout, stderr;
    }
    [StructLayout(LayoutKind.Sequential)]
    struct Child { public IntPtr process, thread; public int pid, tid; }
    [DllImport("kernel32", CharSet=CharSet.Unicode, SetLastError=true)]
    static extern bool CreateProcess(string app, StringBuilder args, IntPtr pa, IntPtr ta,
        bool inherit, uint flags, IntPtr env, string cwd, ref Startup startup, out Child child);
    [DllImport("kernel32")] static extern IntPtr GetStdHandle(int id);
    [DllImport("kernel32", SetLastError=true)] static extern IntPtr OpenProcess(uint access, bool inherit, int pid);
    [DllImport("kernel32", SetLastError=true)] static extern uint WaitForMultipleObjects(uint count, IntPtr[] handles, bool all, uint timeout);
    [DllImport("kernel32")] static extern bool GetExitCodeProcess(IntPtr process, out int code);

    [DllImport("kernel32", SetLastError=true)] static extern IntPtr CreateJobObject(IntPtr attrs, string name);
    [DllImport("kernel32", SetLastError=true)] static extern bool SetInformationJobObject(IntPtr job, int kind, byte[] info, int size);
    [DllImport("kernel32", SetLastError=true)] static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);
    [DllImport("kernel32")] static extern IntPtr GetCurrentProcess();

    public static int Run(string exe, string command, int parentPid) {
        IntPtr parent = OpenProcess(0x100000, false, parentPid); // SYNCHRONIZE
        if (parent == IntPtr.Zero) throw new Win32Exception();
        // Only this helper holds the job handle. When it exits, close all its Code
        // descendants, including the extension host, without enumerating unrelated PIDs.
        IntPtr job = CreateJobObject(IntPtr.Zero, null);
        // JOBOBJECT_EXTENDED_LIMIT_INFORMATION.BasicLimitInformation.LimitFlags
        byte[] limits = new byte[IntPtr.Size == 8 ? 144 : 112];
        BitConverter.GetBytes(0x2000).CopyTo(limits, 16); // JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
        if (job == IntPtr.Zero || !SetInformationJobObject(job, 9, limits, limits.Length)
            || !AssignProcessToJobObject(job, GetCurrentProcess())) throw new Win32Exception();
        string name = "T3Undo" + Guid.NewGuid().ToString("N");
        if (CreateDesktop(name, IntPtr.Zero, IntPtr.Zero, 0, 0x1FF, IntPtr.Zero) == IntPtr.Zero)
            throw new Win32Exception(Marshal.GetLastWin32Error(), "CreateDesktop failed");
        Startup start = new Startup {
            size = Marshal.SizeOf(typeof(Startup)), desktop = name,
            flags = 0x100, stdin = GetStdHandle(-10), stdout = GetStdHandle(-11), stderr = GetStdHandle(-12)
        };
        Child child;
        var args = new StringBuilder(command);
        if (!CreateProcess(exe, args, IntPtr.Zero, IntPtr.Zero, true, 0x08000000,
                           IntPtr.Zero, null, ref start, out child)) throw new Win32Exception();
        int result;
        // Closing the job also works if the Node verifier is interrupted or killed.
        uint ended = WaitForMultipleObjects(2, new[] { child.process, parent }, false, 0xffffffff);
        if (ended == 1) return 1;
        if (ended != 0 || !GetExitCodeProcess(child.process, out result))
            throw new Win32Exception();
        return result;
    }
}
'@
exit [UndoDesktop]::Run($env:VSCODE_BIN, $env:T3_UNDO_COMMAND, [int]$env:T3_UNDO_PARENT)
