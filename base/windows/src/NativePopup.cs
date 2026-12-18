using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Windows.Forms;

// USER32 owns the modal menu loop. The transparent scene never becomes its foreground owner.
internal sealed class DesktopPopup : NativeWindow, IDisposable
{
    private const uint Disabled = 0x3, Checked = 0x8, Submenu = 0x10, Separator = 0x800;
    private const uint ReturnCommand = 0x100, NoNotify = 0x80, RightButton = 0x2;
    private readonly Dictionary<uint, ToolStripItem> commands = new Dictionary<uint, ToolStripItem>();
    private readonly Dictionary<ToolStripMenuItem, IntPtr> submenus = new Dictionary<ToolStripMenuItem, IntPtr>();

    public IntPtr MenuHandle { get; private set; }

    public ToolStripItem Show(ToolStripItemCollection items, Point position)
    {
        EnsureOwner();
        commands.Clear();
        submenus.Clear();
        MenuHandle = Build(items);
        var previous = GetForegroundWindow();
        ShowWindow(Handle, 4); // SW_SHOWNOACTIVATE
        if (!SetForegroundWindow(Handle))
        {
            ShowWindow(Handle, 5); // The user requested this menu explicitly.
            SetForegroundWindow(Handle);
        }

        try
        {
            uint id = TrackPopupMenuEx(MenuHandle, ReturnCommand | NoNotify | RightButton,
                position.X, position.Y, Handle, IntPtr.Zero);
            ToolStripItem selected;
            return commands.TryGetValue(id, out selected) ? selected : null;
        }
        finally
        {
            PostMessage(Handle, 0, IntPtr.Zero, IntPtr.Zero);
            if (GetForegroundWindow() == Handle && previous != IntPtr.Zero && previous != Handle && IsWindow(previous))
                SetForegroundWindow(previous);
            ShowWindow(Handle, 0);
            DestroyMenu(MenuHandle);
            MenuHandle = IntPtr.Zero;
        }
    }

    public IntPtr SubmenuHandle(ToolStripMenuItem item)
    {
        IntPtr result;
        return submenus.TryGetValue(item, out result) ? result : IntPtr.Zero;
    }

    private void EnsureOwner()
    {
        if (Handle != IntPtr.Zero) return;
        Rectangle screen = SystemInformation.VirtualScreen;
        CreateHandle(new CreateParams {
            Caption = "豆荚菜单", Style = unchecked((int)0x80000000), ExStyle = 0x80,
            X = screen.Left - 2, Y = screen.Top - 2, Width = 1, Height = 1
        });
    }

    private IntPtr Build(ToolStripItemCollection items)
    {
        var menu = CreatePopupMenu();
        if (menu == IntPtr.Zero) throw new Win32Exception(Marshal.GetLastWin32Error());
        try
        {
            foreach (ToolStripItem item in items)
            {
                if (!item.Available) continue;
                if (item is ToolStripSeparator)
                {
                    if (!AppendMenu(menu, Separator, UIntPtr.Zero, null)) throw LastError();
                    continue;
                }
                var entry = (ToolStripMenuItem)item;
                uint flags = (entry.Enabled ? 0u : Disabled) | (entry.Checked ? Checked : 0u);
                if (entry.HasDropDownItems)
                {
                    IntPtr child = Build(entry.DropDownItems);
                    if (!AppendMenu(menu, flags | Submenu, new UIntPtr((ulong)child.ToInt64()), entry.Text))
                    {
                        var error = LastError();
                        DestroyMenu(child);
                        throw error;
                    }
                    submenus.Add(entry, child);
                }
                else
                {
                    uint id = (uint)commands.Count + 1;
                    if (!AppendMenu(menu, flags, new UIntPtr(id), entry.Text)) throw LastError();
                    commands.Add(id, entry);
                }
            }
            return menu;
        }
        catch
        {
            DestroyMenu(menu);
            throw;
        }
    }

    private static Win32Exception LastError() { return new Win32Exception(Marshal.GetLastWin32Error()); }

    public void Dispose()
    {
        if (Handle != IntPtr.Zero) DestroyHandle();
    }

    [DllImport("user32.dll", SetLastError=true)] private static extern IntPtr CreatePopupMenu();
    [DllImport("user32.dll", CharSet=CharSet.Unicode, SetLastError=true)]
    private static extern bool AppendMenu(IntPtr menu,uint flags,UIntPtr id,string text);
    [DllImport("user32.dll")] private static extern bool DestroyMenu(IntPtr menu);
    [DllImport("user32.dll")] private static extern uint TrackPopupMenuEx(IntPtr menu,uint flags,int x,int y,IntPtr owner,IntPtr parameters);
    [DllImport("user32.dll")] private static extern bool ShowWindow(IntPtr window,int command);
    [DllImport("user32.dll")] private static extern bool SetForegroundWindow(IntPtr window);
    [DllImport("user32.dll")] private static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] private static extern bool IsWindow(IntPtr window);
    [DllImport("user32.dll")] private static extern bool PostMessage(IntPtr window,uint message,IntPtr wp,IntPtr lp);
}
