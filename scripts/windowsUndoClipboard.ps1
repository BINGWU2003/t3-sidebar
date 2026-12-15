# An auxiliary desktop still shares the interactive window station's clipboard.
# Preserve native formats in memory and restore only while we own the sequence.
$ErrorActionPreference = 'Stop'
Add-Type -ReferencedAssemblies System.Drawing,System.Windows.Forms -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;

public static class UndoClipboard {
    [DllImport("user32", SetLastError=true)] static extern bool OpenClipboard(IntPtr owner);
    [DllImport("user32")] static extern bool CloseClipboard();
    [DllImport("user32", SetLastError=true)] static extern bool EmptyClipboard();
    [DllImport("user32")] static extern uint GetClipboardSequenceNumber();
    [DllImport("user32")] static extern IntPtr GetClipboardOwner();
    [DllImport("user32", SetLastError=true)] static extern uint EnumClipboardFormats(uint format);
    [DllImport("user32")] static extern IntPtr GetClipboardData(uint format);
    [DllImport("user32", SetLastError=true)] static extern IntPtr SetClipboardData(uint format, IntPtr data);
    [DllImport("ole32")] static extern IntPtr OleDuplicateData(IntPtr data, uint format, uint flags);
    [DllImport("user32", CharSet=CharSet.Unicode)] static extern uint RegisterClipboardFormat(string name);
    [DllImport("kernel32")] static extern IntPtr GlobalAlloc(uint flags, UIntPtr size);

    [DllImport("kernel32")] static extern IntPtr GlobalLock(IntPtr memory);
    [DllImport("kernel32")] static extern bool GlobalUnlock(IntPtr memory);
    [DllImport("user32")] static extern bool IsClipboardFormatAvailable(uint format);

    static IntPtr Bytes(byte[] bytes, int start) {
        int size = bytes.Length - start;
        IntPtr memory = GlobalAlloc(0x42, (UIntPtr)size);
        IntPtr ptr = GlobalLock(memory);
        if (ptr == IntPtr.Zero) throw new Win32Exception();
        Marshal.Copy(bytes, start, ptr, size);
        GlobalUnlock(memory);
        return memory;
    }

    [DllImport("kernel32")] static extern void SetLastError(uint code);
    // EnumClipboardFormats returns zero both on failure and at end of enumeration.
    // .NET Framework does not clear a previous Win32 error before a P/Invoke.
    static uint NextFormat(uint previous) {
        SetLastError(0);
        uint next = EnumClipboardFormats(previous);
        int error = Marshal.GetLastWin32Error();
        if (next == 0 && error != 0) throw new Win32Exception(error, "EnumClipboardFormats failed: " + error);
        return next;
    }
    static void Open(IntPtr owner) {
        for (int i = 0; i < 100; i++) {
            if (OpenClipboard(owner)) return;
            Thread.Sleep(25);
        }
        throw new Win32Exception();
    }
    static void Put(uint format, IntPtr data) {
        if (format == 0 || data == IntPtr.Zero || SetClipboardData(format, data) == IntPtr.Zero)
            throw new Win32Exception();
    }
    public static void Paste(string path) {
        using (var owner = new Control())
        using (var image = new Bitmap(path)) {
            var saved = new List<KeyValuePair<uint, IntPtr>>();
            uint sequence = 0;
            bool released = false;
            Open(owner.Handle);
            try {
                uint format = 0;
                while ((format = NextFormat(format)) != 0) {
                    // Windows synthesizes CF_BITMAP from a DIB on demand.
                    if (format == 2 && IsClipboardFormatAvailable(8)) continue;
                    IntPtr data = GetClipboardData(format);
                    IntPtr copy = data == IntPtr.Zero ? IntPtr.Zero : OleDuplicateData(data, format, 0);
                    if (copy == IntPtr.Zero) throw new Exception("Cannot preserve clipboard format " + format);
                    saved.Add(new KeyValuePair<uint, IntPtr>(format, copy));
                }

                var png = Bytes(File.ReadAllBytes(path), 0);
                IntPtr dib;
                using (var bmp = new MemoryStream()) {
                    image.Save(bmp, System.Drawing.Imaging.ImageFormat.Bmp);
                    dib = Bytes(bmp.ToArray(), 14); // Strip BITMAPFILEHEADER for CF_DIB.
                }
                if (!EmptyClipboard()) throw new Win32Exception();
                try {
                    Put(RegisterClipboardFormat("ExcludeClipboardContentFromMonitorProcessing"), GlobalAlloc(0x42, (UIntPtr)4));
                    Put(RegisterClipboardFormat("PNG"), png);
                    Put(8, dib);
                    CloseClipboard();
                    released = true;
                    sequence = GetClipboardSequenceNumber();
                    Console.WriteLine("ready");
                    Console.ReadLine(); // released on paste, failure or parent exit
                } finally {
                    if (released) Open(owner.Handle);
                    if (!released || (GetClipboardOwner() == owner.Handle && sequence == GetClipboardSequenceNumber())) {
                        if (!EmptyClipboard()) throw new Win32Exception();
                        foreach (var entry in saved) Put(entry.Key, entry.Value);
                    }
                }
            } finally { CloseClipboard(); }
        }
    }
}
'@
$mutex = New-Object System.Threading.Mutex($false, 'Local\T3NativeUndoClipboard')
try {
    try { $locked = $mutex.WaitOne(65000) } catch [System.Threading.AbandonedMutexException] { $locked = $true }
    if (!$locked) { throw 'Another undo check is using the clipboard.' }
    try { [UndoClipboard]::Paste($env:T3_UNDO_PNG) } catch { [Console]::Error.WriteLine($_.Exception.InnerException.ToString()); throw }
} finally {
    if ($locked) { $mutex.ReleaseMutex() }
    $mutex.Dispose()
}
