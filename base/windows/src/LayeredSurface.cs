using System;
using System.ComponentModel;
using System.Drawing;
using System.Runtime.InteropServices;

// A top-down 32-bit DIB consumes premultiplied BGRA. USER32 composites and hit-tests its alpha.
internal sealed class LayeredSurface : IDisposable
{
    private readonly Size size;
    private readonly IntPtr dc, dib, restore, bits;
    private readonly int[] scaled;
    private int[] source, regionData;

    public LayeredSurface(int width, int height)
    {
        size = new Size(width, height);
        scaled = new int[width * height];
        dc = CreateCompatibleDC(IntPtr.Zero);
        if (dc == IntPtr.Zero) throw new Win32Exception(Marshal.GetLastWin32Error());
        var info = new BitmapHeader
        {
            length = 40, width = width, height = -height, planes = 1, bpp = 32
        };
        dib = CreateDIBSection(dc, ref info, 0, out bits, IntPtr.Zero, 0);
        if (dib == IntPtr.Zero)
        {
            int error = Marshal.GetLastWin32Error();
            DeleteDC(dc);
            throw new Win32Exception(error);
        }
        restore = SelectObject(dc, dib);
    }

    public void Fill(byte[] data, int width, int height, int scale, int bubbleTop)
    {
        if (source == null) source = new int[width*height];
        Buffer.BlockCopy(data, 0, source, 0, data.Length);
        for (int y = 0; y < height; y++)
        {
            int row = y * scale * size.Width;
            for (int x = 0; x < width; x++)
            {
                int pixel = source[y * width + x];
                for (int i = 0; i < scale; i++) scaled[row + x*scale + i] = pixel;
            }
            for (int i = 1; i < scale; i++) Array.Copy(scaled, row, scaled, row + i*size.Width, size.Width);
        }
        if (bubbleTop >= 0 && scale > 1) FeatherBubbleEdge(width, height, scale, bubbleTop);
        Marshal.Copy(scaled, 0, bits, scaled.Length);
        UpdateRegionData();
    }

    private void FeatherBubbleEdge(int width, int height, int scale, int bubbleTop)
    {
        int half = scale / 2;
        int span = 2 * scale;
        for (int y = bubbleTop; y < height - 1; y++)
        {
            for (int x = 1; x < width - 1; x++)
            {
                uint alpha = (uint)source[y * width + x] >> 24;
                if (alpha == 0 || alpha == 255) continue;
                // Only interpolate where this translucent contour pixel contributes.
                // The scenery and the cat are enlarged with nearest-neighbor sampling.
                int left = (x - 1) * scale + half;
                int top = Math.Max(bubbleTop * scale, (y - 1) * scale + half);
                for (int py = top; py < (y + 1) * scale + half; py++)
                {
                    int sy = (2 * py + 1 - scale) / span;
                    int fy = (2 * py + 1 - scale) % span;
                    for (int px = left; px < (x + 1) * scale + half; px++)
                    {
                        int sx = (2 * px + 1 - scale) / span;
                        int fx = (2 * px + 1 - scale) % span;
                        int i = sy * width + sx;
                        scaled[py * size.Width + px] = Interpolate(
                            source[i], source[i+1], source[i+width], source[i+width+1], fx, fy, span);
                    }
                }
            }
        }
    }

    private static int Interpolate(int tl, int tr, int bl, int br, int fx, int fy, int span)
    {
        int wTL = (span-fx)*(span-fy), wTR = fx*(span-fy);
        int wBL = (span-fx)*fy, wBR = fx*fy;
        int total = span*span, pixel = 0;
        for (int shift = 0; shift < 32; shift += 8)
        {
            int sum = ((tl >> shift) & 255)*wTL + ((tr >> shift) & 255)*wTR
                + ((bl >> shift) & 255)*wBL + ((br >> shift) & 255)*wBR;
            pixel |= ((sum + total/2) / total) << shift;
        }
        return pixel;
    }

    public Bitmap Snapshot()
    {
        var image = new Bitmap(size.Width, size.Height, System.Drawing.Imaging.PixelFormat.Format32bppPArgb);
        var data = image.LockBits(new Rectangle(Point.Empty, size), System.Drawing.Imaging.ImageLockMode.WriteOnly, image.PixelFormat);
        try { Marshal.Copy(scaled, 0, data.Scan0, scaled.Length); }
        finally { image.UnlockBits(data); }
        return image;
    }

    private void UpdateRegionData()
    {
        if (regionData == null) regionData = new int[8 + size.Height*8];
        int count = 0, left = size.Width, top = size.Height, right = 0, bottom = 0;
        for (int y = 0; y < size.Height; y++)
        {
            int row = y*size.Width;
            int x = 0;
            while (x < size.Width)
            {
                while (x<size.Width && (uint)scaled[row+x] >> 24 == 0) x++;
                int first = x;
                while (x<size.Width && (uint)scaled[row+x] >> 24 != 0) x++;
                if (first == x) continue;
                int at = 8 + count*4;
                if (at == regionData.Length) Array.Resize(ref regionData, regionData.Length*2);
                regionData[at] = first;
                regionData[at+1] = y;
                regionData[at+2] = x;
                regionData[at+3] = y+1;
                left = Math.Min(left, regionData[at]); top = Math.Min(top, regionData[at+1]);
                right = Math.Max(right, regionData[at+2]); bottom = Math.Max(bottom, regionData[at+3]);
                count++;
            }
        }
        regionData[0] = 32; // sizeof(RGNDATAHEADER)
        regionData[1] = 1;  // RDH_RECTANGLES
        regionData[2] = count;
        regionData[3] = count*16;
        regionData[4] = left;
        regionData[5] = top;
        regionData[6] = right;
        regionData[7] = bottom;
    }

    public void Show(IntPtr window, Point location)
    {
        var zero = Point.Empty;
        var dimensions = size;
        var blend = new BlendFunction { opacity = 255, alpha = 1 };
        if (!UpdateLayeredWindow(window, IntPtr.Zero, ref location, ref dimensions, dc, ref zero, 0, ref blend, 2))
            throw new Win32Exception(Marshal.GetLastWin32Error());
        // An alpha-zero run is absent from the actual HWND region as well as the bitmap.
        IntPtr shape = regionData == null || regionData[2] == 0
            ? CreateRectRgn(0,0,0,0)
            : ExtCreateRegion(IntPtr.Zero, (uint)(32 + regionData[3]), regionData);
        if (shape == IntPtr.Zero) throw new Win32Exception(Marshal.GetLastWin32Error());
        if (SetWindowRgn(window, shape, true) == 0)
        {
            int error = Marshal.GetLastWin32Error();
            DeleteObject(shape);
            throw new Win32Exception(error);
        }
    }

    public void Dispose()
    {
        SelectObject(dc, restore);
        DeleteObject(dib);
        DeleteDC(dc);
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct BitmapHeader
    {
        public uint length;
        public int width, height;
        public ushort planes, bpp;
        public uint compression, imageSize;
        public int pixelsX, pixelsY;
        public uint colors, importantColors;
    }
    [StructLayout(LayoutKind.Sequential, Pack=1)]
    private struct BlendFunction
    {
        public byte operation, flags, opacity, alpha;
    }
    [DllImport("gdi32.dll", SetLastError=true)] private static extern IntPtr CreateCompatibleDC(IntPtr dc);
    [DllImport("gdi32.dll", SetLastError=true)]
    private static extern IntPtr CreateDIBSection(IntPtr dc, ref BitmapHeader bitmap, uint usage, out IntPtr pixelData, IntPtr section, uint offset);
    [DllImport("gdi32.dll", SetLastError=true)] private static extern IntPtr ExtCreateRegion(IntPtr transform,uint bytes,int[] data);
    [DllImport("gdi32.dll")] private static extern IntPtr CreateRectRgn(int l,int t,int r,int b);
    [DllImport("user32.dll", SetLastError=true)] private static extern int SetWindowRgn(IntPtr window,IntPtr rgn,bool redraw);
    [DllImport("gdi32.dll")] private static extern IntPtr SelectObject(IntPtr dc, IntPtr obj);
    [DllImport("gdi32.dll")] private static extern bool DeleteObject(IntPtr obj);
    [DllImport("gdi32.dll")] private static extern bool DeleteDC(IntPtr dc);
    [DllImport("user32.dll", SetLastError=true)]
    private static extern bool UpdateLayeredWindow(IntPtr window, IntPtr dst, ref Point location, ref Size size,
        IntPtr src, ref Point zero, int key, ref BlendFunction blend, uint flags);
}
