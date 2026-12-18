using System;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;

[assembly: System.Reflection.AssemblyVersion("0.2.1.0")]
[assembly: System.Reflection.AssemblyProduct("豆荚的一天")]
internal static class Program
{
    [STAThread]
    private static void Main()
    {
        try {
            if (String.IsNullOrWhiteSpace(CoreWebView2Environment.GetAvailableBrowserVersionString())) throw new InvalidOperationException();
        } catch (Exception) {
            MessageBox.Show("请先安装或修复 Microsoft Edge WebView2 运行时，见 README.md。", "豆荚的一天");
            return;
        }
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        using (var single = new System.Threading.Mutex(false, @"Local\DoujiaDay.Portable.RC021"))
        {
            if (!single.WaitOne(0)) return;
            try { Application.Run(new OverlayWindow()); }
            catch (UnauthorizedAccessException) { MessageBox.Show("请解压到有写入权限的个人文件夹。", "豆荚的一天"); }
            catch (IOException) { MessageBox.Show("无法写入设置，请检查解压目录和磁盘空间。", "豆荚的一天"); }
            finally { single.ReleaseMutex(); }
        }
    }
}

internal sealed partial class OverlayWindow : Form
{
    private const string Host = "doujia.example";
    private const string Page = "https://doujia.example/index.html";
    private const int ArtWidth = 264, ArtHeight = 132, BubbleTop = 20, BubbleCore = 174, BubbleHeight = BubbleTop + BubbleCore;
    private static readonly string[] Names = {
        "清晨公寓", "早地铁", "上午办公", "午餐小馆", "下午画稿", "下午审稿",
        "傍晚收工", "晚地铁", "夜公寓", "深夜蜷睡"
    };
    private readonly string root = Path.GetFullPath(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, ".."));
    private readonly string runtime;
    private readonly JavaScriptSerializer json = new JavaScriptSerializer();
    private readonly Control engineWindow = new Control();
    private readonly Timer renderTimer = new Timer { Interval = 116 };
    private readonly System.Diagnostics.Stopwatch renderClock = System.Diagnostics.Stopwatch.StartNew();
    private double nextSample;
    private const double ActiveStep = 1000.0 / 30;
    private readonly Timer dragTimer = new Timer { Interval = 16 };
    private readonly ContextMenuStrip menu = new ContextMenuStrip();
    private readonly DesktopPopup popup = new DesktopPopup();
    private readonly NotifyIcon tray = new NotifyIcon();
    private static readonly string[] CatIds = { "doujia", "orange", "ragdoll", "devon", "tuxedo" };
    private static readonly string[] CatNames = { "豆荚", "橘猫", "布偶", "德文", "奶牛猫" };
    private readonly ToolStripMenuItem catMenu = new ToolStripMenuItem("切换猫咪");
    private readonly ToolStripMenuItem[] catItems = new ToolStripMenuItem[CatIds.Length];
    private readonly ToolStripMenuItem[] sceneItems = new ToolStripMenuItem[Names.Length];
    private readonly ToolStripMenuItem status, liveItem, visitorItem, rimItem, moveItem, showItem, pinItem, exitItem, sceneMenu, appearanceMenu, roundedItem, bubbleItem;
    private readonly ToolStripMenuItem[] sizeItems = new ToolStripMenuItem[3];
    private CoreWebView2Controller controller;
    private CoreWebView2 web;
    private LayeredSurface surface;
    private SceneFrame last;
    private byte[] painted;
    private int FrameHeight { get { return (last == null ? prefs.Bubble : last.bubble) ? BubbleHeight : ArtHeight; } }
    private Prefs prefs;
    private bool reading, pressed, moved, ready, placing, ignorePlaceButton, menuOpen;
    private string pendingCat;
    private Point grabPoint, grabOrigin, placementOrigin;
    private DateTime grabbedAt;

    public OverlayWindow()
    {
        SetStyle(ControlStyles.Selectable, false);
        runtime = Path.Combine(root, "runtime");
        Directory.CreateDirectory(runtime);
        prefs = LoadPrefs();
        Text = "豆荚的一天 · 离线 RC1";
        ShowInTaskbar = false;
        AutoScaleMode = AutoScaleMode.None;
        FormBorderStyle = FormBorderStyle.None;
        StartPosition = FormStartPosition.Manual;
        ClientSize = new Size(ArtWidth * prefs.Scale, FrameHeight * prefs.Scale);
        int lowerEdge = prefs.BottomAnchored ? prefs.Y : prefs.Y + (prefs.Bubble ? BubbleCore : ArtHeight)*prefs.Scale;
        Location = OnDisplay(new Point(prefs.X, lowerEdge-Height));

        status = new ToolStripMenuItem("正在载入") { Enabled = false };
        liveItem = new ToolStripMenuItem("回到本机时间");
        liveItem.Click += async delegate { await Command("live"); };
        sceneMenu = new ToolStripMenuItem("试玩场景");
        for (int i = 0; i < Names.Length; i++)
        {
            int index = i;
            var item = new ToolStripMenuItem(Names[i]);
            item.Click += async delegate { await Command("preview", index); };
            sceneItems[i] = item;
            sceneMenu.DropDownItems.Add(item);
        }
        visitorItem = new ToolStripMenuItem("试玩午餐访客");
        visitorItem.Click += async delegate { await Command("visitor"); };
        var actions = new ToolStripMenuItem("试玩互动");
        var first = new ToolStripMenuItem("物件互动 · 一");
        var second = new ToolStripMenuItem("物件互动 · 二");
        first.Click += async delegate { await Command("story",1); };
        second.Click += async delegate { await Command("story",2); };
        rimItem = new ToolStripMenuItem("泡沿访客");
        rimItem.Click += async delegate { await Command("rim"); };
        actions.DropDownItems.AddRange(new ToolStripItem[] { first, second, rimItem });
        for (int i = 0; i < CatIds.Length; i++)
        {
            string id = CatIds[i];
            var item = new ToolStripMenuItem(CatNames[i]);
            item.Click += async delegate {
                if (!ready || IsDisposed) return;
                pendingCat = id;
                await web.ExecuteScriptAsync("DesktopOverlay.command('cat'," + json.Serialize(id) + ")");
            };
            catItems[i] = item;
            catMenu.DropDownItems.Add(item);
        }
        appearanceMenu = new ToolStripMenuItem("外观");
        roundedItem = new ToolStripMenuItem("圆角小场景");
        bubbleItem = new ToolStripMenuItem("气泡");
        roundedItem.Click += async delegate { await ChangeAppearance(false); };
        bubbleItem.Click += async delegate { await ChangeAppearance(true); };
        appearanceMenu.DropDownItems.AddRange(new ToolStripItem[] { roundedItem, bubbleItem });
        var sizes = new ToolStripMenuItem("大小");
        for (int n = 1; n <= 3; n++)
        {
            int scale = n;
            var item = new ToolStripMenuItem(new[] { "小", "中", "大" }[n-1]);
            item.Click += delegate { SetScale(scale); };
            sizeItems[n-1] = item;
            sizes.DropDownItems.Add(item);
        }
        moveItem = new ToolStripMenuItem("移动位置");
        moveItem.Click += delegate
        {
            if (placing) EndPlacement(false);
            else StartPlacement();
        };
        showItem = new ToolStripMenuItem("隐藏");
        showItem.Click += delegate { ToggleVisible(); };
        pinItem = new ToolStripMenuItem("保持置顶");
        pinItem.Click += delegate { SetPinned(!prefs.Pinned); };
        exitItem = new ToolStripMenuItem("退出");
        exitItem.Click += delegate { Close(); };
        menu.Items.AddRange(new ToolStripItem[] {
            status, liveItem, sceneMenu, visitorItem, actions, new ToolStripSeparator(), catMenu, appearanceMenu, sizes, moveItem, pinItem, showItem, exitItem
        });
        tray.Text = Text;
        tray.Icon = SystemIcons.Application;
        tray.Visible = true;
        tray.MouseClick += delegate(object sender, MouseEventArgs e)
        {
            if (e.Button == MouseButtons.Left) ToggleVisible();
            else if (e.Button == MouseButtons.Right) ShowDesktopMenu(Cursor.Position);
        };

        renderTimer.Tick += async delegate {
            if (renderTimer.Interval == 15 && renderClock.Elapsed.TotalMilliseconds + 2 < nextSample) return;
            await ReadFrame();
        };
        dragTimer.Tick += async delegate
        {
            if (placing) TickPlacement();
            else if (GetAsyncKeyState(1) < 0) TrackPointer();
            else await ReleasePointer();
        };
        Shown += async delegate
        {
            if (surface != null) return;
            surface = new LayeredSurface(Width, Height);
            surface.Show(Handle, Location);
            SetPinned(prefs.Pinned, false);
            await StartEngine();
        };
        FormClosed += delegate
        {
            renderTimer.Dispose();
            dragTimer.Dispose();
            if (controller != null) controller.Close();
            engineWindow.Dispose();
            if (surface != null) surface.Dispose();
            tray.Visible = false;
            tray.Dispose();
            popup.Dispose();
            menu.Dispose();
            SavePrefs();
        };
    }

    protected override bool ShowWithoutActivation { get { return true; } }
    protected override CreateParams CreateParams
    {
        get
        {
            var value = base.CreateParams;
            value.ExStyle |= 0x00080000 | 0x08000000 | 0x00000080; // layered, no activate, tool window
            return value;
        }
    }
    protected override void WndProc(ref Message message)
    {
        switch (message.Msg)
        {
            case 0x21: message.Result = new IntPtr(3); return; // WM_MOUSEACTIVATE / MA_NOACTIVATE
            case 0x201: if (!placing) BeginPointer(Cursor.Position); return;
            case 0x200: if (pressed) TrackPointer(); return;
            case 0x202: if (placing) EndPlacement(false); else FinishPointer(); return;
            case 0x204: return;
            case 0x205: ShowDesktopMenu(Cursor.Position); return;
            case 0x20a: ScrollPointer(unchecked((short)(message.WParam.ToInt64()>>16))); return;
        }
        base.WndProc(ref message);
    }

    private void ShowDesktopMenu(Point screenPosition)
    {
        if (menuOpen) return;
        status.Text = last == null ? "正在载入" : FormatState(last);
        rimItem.Enabled = ready && prefs.Bubble && last != null && last.scene != 9;
        liveItem.Enabled = sceneMenu.Enabled = visitorItem.Enabled = catMenu.Enabled = appearanceMenu.Enabled = ready;
        roundedItem.Checked = !prefs.Bubble;
        bubbleItem.Checked = prefs.Bubble;
        showItem.Text = Visible ? "隐藏" : "显示";
        moveItem.Text = placing ? "放下猫咪" : "移动位置";
        pinItem.Checked = prefs.Pinned;
        for (int i = 0; i < sizeItems.Length; i++) sizeItems[i].Checked = i+1 == prefs.Scale;
        ToolStripItem selection;
        menuOpen = true;
        try { selection = popup.Show(menu.Items, screenPosition); }
        catch (System.ComponentModel.Win32Exception error)
        {
            File.WriteAllText(Path.Combine(runtime, "menu-error.txt"), error.ToString());
            return;
        }
        finally
        {
            menuOpen = false;
            if (Visible && !IsDisposed) PaintLayer();
        }
        if (selection != null && !IsDisposed) selection.PerformClick();
    }

    private async Task StartEngine()
    {
        try
        {
            var options = new CoreWebView2EnvironmentOptions("--disable-background-timer-throttling --disable-renderer-backgrounding");
            var env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(runtime, "profile"), options);
            if (IsDisposed) return;
            controller = await env.CreateCoreWebView2ControllerAsync(engineWindow.Handle);
            if (IsDisposed) { controller.Close(); return; }
            controller.IsVisible = false;
            controller.Bounds = new Rectangle(0, 0, ArtWidth, ArtHeight);
            web = controller.CoreWebView2;
            web.SetVirtualHostNameToFolderMapping(Host, Path.Combine(root, "web"), CoreWebView2HostResourceAccessKind.DenyCors);
            web.Settings.AreDevToolsEnabled = false;
            web.Settings.AreDefaultContextMenusEnabled = false;
            web.Settings.AreBrowserAcceleratorKeysEnabled = false;
            web.Settings.IsZoomControlEnabled = false;
            string startPage = Page;
            if (Array.IndexOf(CatIds, prefs.Cat) >= 0) startPage += "?cat=" + prefs.Cat;
            web.NavigationStarting += delegate(object sender, CoreWebView2NavigationStartingEventArgs e) { e.Cancel = e.Uri != startPage; };
            web.NewWindowRequested += delegate(object sender, CoreWebView2NewWindowRequestedEventArgs e) { e.Handled = true; };
            web.PermissionRequested += delegate(object sender, CoreWebView2PermissionRequestedEventArgs e) { e.State = CoreWebView2PermissionState.Deny; };
            web.DownloadStarting += delegate(object sender, CoreWebView2DownloadStartingEventArgs e) { e.Cancel = true; };
            web.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All);
            web.WebResourceRequested += delegate(object sender, CoreWebView2WebResourceRequestedEventArgs e)
            {
                Uri uri;
                if (Uri.TryCreate(e.Request.Uri, UriKind.Absolute, out uri) && uri.Scheme == "https" && uri.IsDefaultPort)
                {
                    if (uri.Host == Host && e.Request.Method == "GET" && String.IsNullOrEmpty(uri.UserInfo)) return;
                }
                e.Response = env.CreateWebResourceResponse(null, 403, "Request outside desktop overlay", "");
            };
            web.NavigationCompleted += async delegate(object sender, CoreWebView2NavigationCompletedEventArgs e)
            {
                if (!e.IsSuccess) { Failure(e.WebErrorStatus.ToString()); return; }
                if (prefs.Bubble) await web.ExecuteScriptAsync("DesktopOverlay.command('appearance',1)");
                if (!IsDisposed) renderTimer.Start();
            };
            web.Navigate(startPage);
        }
        catch (Exception error) { if (!IsDisposed) Failure(error.Message); }
    }

    private int PointerValue(Point screen)
    {
        Point p = PointToClient(screen);
        int x = (int)Math.Floor((double)p.X / prefs.Scale);
        int y = (int)Math.Floor((double)p.Y / prefs.Scale) + (FrameHeight == BubbleHeight ? -BubbleTop : 28);
        if (x < 0 || x >= ArtWidth || y < 0 || y >= BubbleCore) return -1;
        return y * 512 + x;
    }

    private async Task ReadFrame()
    {
        if (reading || menuOpen || (!Visible && pendingCat == null) || IsDisposed || web == null) return;
        reading = true;
        try
        {
            double now = renderClock.Elapsed.TotalMilliseconds;
            // Absolute deadlines avoid accumulating timer drift. Never queue a backlog.
            nextSample = nextSample > 0 && Math.Abs(now-nextSample)<ActiveStep
                ? nextSample+ActiveStep : now+ActiveStep;
            int pointer = placing || pressed ? -1 : PointerValue(Cursor.Position);
            var response = await web.ExecuteScriptAsync("(function(){try{return DesktopOverlay.draw(" + pointer + ")}catch(error){return {fault:String(error)}}})()");
            if (IsDisposed) return;
            if (response == "null")
            {
                if(last!=null && last.wait>33) renderTimer.Interval=last.wait;
                return;
            }
            // WebView2 can reorder properties. Peel off the ASCII payload only
            // when it is unescaped, otherwise use the regular JSON reader.
            const string marker = "\"pixels\":\"";
            int boundary = response.IndexOf(marker, StringComparison.Ordinal);
            int offset=boundary+marker.Length;
            int end=boundary<0 ? -1 : response.IndexOf('"',offset);
            bool fast=end>offset && response.IndexOf('\\',offset,end-offset)<0;
            var frame = json.Deserialize<SceneFrame>(fast ? response.Remove(offset,end-offset) : response);
            if (frame.fault != null) { Failure(frame.fault); return; }
            if (frame.switchError != null)
            {
                pendingCat = null;
                tray.ShowBalloonTip(3000, "切换失败，保留原来的猫咪", frame.switchError, ToolTipIcon.Warning);
                return;
            }
            var bytes = Convert.FromBase64String(fast ? response.Substring(offset,end-offset) : frame.pixels);
            int incomingHeight = frame.bubble ? BubbleHeight : ArtHeight;
            if (bytes.Length != ArtWidth * incomingHeight * 4) throw new InvalidDataException("桌面图层尺寸不正确。");
            painted = bytes;
            if (frame.cat == pendingCat) pendingCat = null;
            if (last == null || last.cat != frame.cat)
            {
                tray.Text = frame.name + "的一天 · 桌面";
                for (int i = 0; i < CatIds.Length; i++) catItems[i].Checked = frame.cat == CatIds[i];
                // Save only after the selected actor has actually rendered.
                if (last != null && Array.IndexOf(CatIds, frame.cat) >= 0)
                {
                    prefs.Cat = frame.cat;
                    SavePrefs();
                }
            }
            last = frame;
            renderTimer.Interval = frame.wait<=33 ? 15 : frame.wait;
            if (ClientSize.Height != FrameHeight * prefs.Scale) ResizeLayer(true);
            status.Text = FormatState(frame);
            if (Visible && !menuOpen) PaintLayer();
            if (!ready)
            {
                ready = true;
            }
        }
        catch (Exception error) { if (!IsDisposed) Failure(error.Message); }
        finally { reading = false; }
    }

    private async Task Command(string action, int value = 0)
    {
        if (!ready || IsDisposed) return;
        await web.ExecuteScriptAsync("DesktopOverlay.command(" + json.Serialize(action) + "," + value + ")");
        if(!IsDisposed && renderTimer.Enabled){
            nextSample=0;
            renderTimer.Interval=15;
            await ReadFrame();
        }
    }

    private async Task ChangeAppearance(bool bubble)
    {
        await Command("appearance", bubble ? 1 : 0);
        prefs.Bubble = bubble;
        SavePrefs();
    }

    private void Failure(string reason)
    {
        renderTimer.Stop();
        tray.Text = "豆荚的一天 · 载入失败";
        status.Text = "载入失败 · 详情见 runtime";
        File.WriteAllText(Path.Combine(runtime, "startup-error.txt"), reason);
    }

    private static string FormatState(SceneFrame frame)
    {
        string time = String.Format("{0:00}:{1:00}", frame.minute/60, frame.minute%60);
        return (frame.mode == "live" ? "本机时间" : "试玩") + " " + time + " · " + Names[frame.scene]
            + (String.IsNullOrEmpty(frame.weatherText) ? "" : " · " + frame.weatherText);
    }

    private void PaintLayer()
    {
        if (surface == null || painted == null) return;
        surface.Fill(painted, ArtWidth, FrameHeight, prefs.Scale, FrameHeight == BubbleHeight ? BubbleTop : -1);
        surface.Show(Handle, Location);
    }

    private void BeginPointer(Point point)
    {
        pressed = true;
        moved = false;
        grabPoint = point;
        grabOrigin = Location;
        grabbedAt = DateTime.UtcNow;
        dragTimer.Start();
    }

    private async void FinishPointer() { await ReleasePointer(); }
    private async void ScrollPointer(int delta)
    {
        if (delta != 0) await Command("scroll", Math.Sign(delta) * 30);
    }

    private void StartPlacement()
    {
        if (!Visible) ToggleVisible();
        pressed = false;
        placementOrigin = Location;
        placing = true;
        ignorePlaceButton = GetAsyncKeyState(1) < 0;
        dragTimer.Start();
    }

    private void TickPlacement()
    {
        if (GetAsyncKeyState(0x1b) < 0) { EndPlacement(true); return; }
        var point = Cursor.Position;
        Location = OnDisplay(new Point(point.X - Width/2, point.Y - Height/2));
        if (GetAsyncKeyState(1) >= 0) ignorePlaceButton = false;
        else if (!ignorePlaceButton) EndPlacement(false);
    }

    private void EndPlacement(bool cancel)
    {
        placing = false;
        dragTimer.Stop();
        if (cancel) Location = placementOrigin;
        SavePrefs();
    }

    private void TrackPointer() { TrackPointer(Cursor.Position); }

    private void TrackPointer(Point current)
    {
        int x = current.X - grabPoint.X, y = current.Y - grabPoint.Y;
        if (!moved && Math.Abs(x)+Math.Abs(y)<5) return;
        moved = true;
        Location = OnDisplay(new Point(grabOrigin.X + x, grabOrigin.Y + y));
    }

    private Task ReleasePointer() { return ReleasePointer(Cursor.Position); }

    private async Task ReleasePointer(Point current)
    {
        if (!pressed) return;
        TrackPointer(current);
        pressed = false;
        dragTimer.Stop();
        if (moved) SavePrefs();
        else if ((DateTime.UtcNow - grabbedAt).TotalMilliseconds >= 600) await Command("pause");
        else await Command("click", PointerValue(current));
    }

    private Point OnDisplay(Point p)
    {
        Rectangle work = Screen.FromRectangle(new Rectangle(p, Size)).WorkingArea;
        return new Point(Math.Max(work.Left, Math.Min(p.X, work.Right - Width)),
                         Math.Max(work.Top, Math.Min(p.Y, work.Bottom - Height)));
    }

    private void SetScale(int scale)
    {
        if (prefs.Scale == scale) return;
        prefs.Scale = scale;
        ResizeLayer(false);
        PaintLayer();
        SavePrefs();
    }

    private void ResizeLayer(bool keepBottom)
    {
        int bottom = Bottom;
        ClientSize = new Size(ArtWidth * prefs.Scale, FrameHeight * prefs.Scale);
        Location = OnDisplay(new Point(Left,keepBottom ? bottom-Height : Top));
        if (surface != null) surface.Dispose();
        surface = new LayeredSurface(Width,Height);
    }

    private void SetPinned(bool value, bool save = true)
    {
        prefs.Pinned = value;
        const int flags = 0x1 | 0x2 | 0x10;
        SetWindowPos(Handle, new IntPtr(value ? -1 : -2), 0, 0, 0, 0, flags);
        if (!value)
        {
            var foreground = GetForegroundWindow();
            if (foreground != IntPtr.Zero && foreground != Handle && (GetWindowLong(foreground, -20) & 8) == 0)
                SetWindowPos(Handle, foreground, 0, 0, 0, 0, flags);
        }
        if (save) SavePrefs();
    }

    private void ToggleVisible()
    {
        if (Visible)
        {
            if (placing) EndPlacement(false);
            Hide();
        }
        else
        {
            Show();
            PaintLayer();
            SetPinned(prefs.Pinned, false);
        }
    }

    private Prefs LoadPrefs()
    {
        try
        {
            var result = json.Deserialize<Prefs>(File.ReadAllText(Path.Combine(runtime, "window.json")));
            if (result != null && result.Scale >= 1 && result.Scale <= 3) return result;
        }
        catch (IOException) { }
        catch (ArgumentException) { }
        catch (InvalidOperationException) { }
        var work = Screen.PrimaryScreen.WorkingArea;
        return new Prefs { Scale = 2, Bubble = true, X = work.Right - ArtWidth*2, Y = work.Bottom - BubbleCore*2, Pinned = true };
    }

    private void SavePrefs()
    {
        prefs.X = Left;
        prefs.Y = Bottom;
        prefs.BottomAnchored = true;
        try { File.WriteAllText(Path.Combine(runtime, "window.json"), json.Serialize(prefs)); }
        catch (IOException) { }
        catch (UnauthorizedAccessException) { }
    }

    [DllImport("user32.dll")] private static extern bool SetWindowPos(IntPtr hwnd, IntPtr after, int x, int y, int width, int height, uint flags);
    [DllImport("user32.dll")] private static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll", EntryPoint="GetWindowLongW")] private static extern int GetWindowLong(IntPtr window, int index);
    [DllImport("user32.dll")] private static extern short GetAsyncKeyState(int key);


    private sealed class Prefs
    {
        public int X { get; set; }
        public int Y { get; set; }
        public int Scale { get; set; }
        public bool Pinned { get; set; }
        public bool Bubble { get; set; }
        public string Cat { get; set; }
        public bool BottomAnchored { get; set; }
    }

    private sealed class SceneFrame
    {
        public string cat { get; set; }
        public string switchError { get; set; }
        public int wait { get; set; }
        public string pixels { get; set; }
        public string name { get; set; }
        public string mode { get; set; }
        public string fault { get; set; }
        public int scene { get; set; }
        public bool bubble { get; set; }
        public double stationSweep { get; set; }
        public int frame { get; set; }
        public int guest { get; set; }
        public int minute { get; set; }
        public int meal { get; set; }
        public string activity { get; set; }
        public int story { get; set; }
        public int beat { get; set; }
        public int sequence { get; set; }
        public bool inbetween { get; set; }
        public string rim { get; set; }
        public int weatherKind { get; set; }
        public string weatherText { get; set; }
    }

}