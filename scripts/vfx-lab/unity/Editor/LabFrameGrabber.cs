using System;
using System.IO;
using UnityEngine;

namespace Lab
{
    /// <summary>
    /// Renders the lab camera into an sRGB render texture at supersampled size
    /// and hands out the raw RGBA bytes of each frame (rows bottom to top). It
    /// also keeps the frame that differs most from the empty stage: the poster.
    /// </summary>
    public sealed class LabFrameGrabber : IDisposable
    {
        readonly Camera camera;
        readonly RenderTexture target;
        readonly Texture2D readback;
        readonly byte[] frame;
        byte[] best;
        float bestScore = -1f;
        byte[] empty, bestEmpty;

        public LabFrameGrabber(Camera camera)
        {
            this.camera = camera;
            Width = LabSettings.Width * LabSettings.Supersample;
            Height = LabSettings.Height * LabSettings.Supersample;
            target = new RenderTexture(Width, Height, 24, RenderTextureFormat.ARGB32, RenderTextureReadWrite.sRGB)
                { hideFlags = HideFlags.HideAndDontSave };
            target.Create();
            readback = new Texture2D(Width, Height, TextureFormat.RGBA32, false, false)
                { hideFlags = HideFlags.HideAndDontSave };
            frame = new byte[Width * Height * 4];
        }

        /// <summary>
        /// Share of the picture the effect covers on the most visible frame, as a person sees it: in
        /// blocks of 4x4 pixels, so hundreds of specks smaller than a pixel do not count, and a dim
        /// block counts for less than a bright one.
        /// </summary>
        public float BestShare => best == null || bestEmpty == null ? 0f : Share(best, bestEmpty, Width, Height);

        static float Share(byte[] a, byte[] b, int width, int height)
        {
            const int block = 4;
            var seen = 0f;
            var peak = 0f;
            for (var y = 0; y < height; y += block)
            for (var x = 0; x < width; x += block)
            {
                int r = 0, g = 0, bl = 0;
                for (var dy = 0; dy < block; dy++)
                for (var i = ((y + dy) * width + x) * 4; i < ((y + dy) * width + x + block) * 4; i += 4)
                {
                    r += a[i] - b[i];
                    g += a[i + 1] - b[i + 1];
                    bl += a[i + 2] - b[i + 2];
                }
                var difference = Math.Max(Math.Abs(r), Math.Max(Math.Abs(g), Math.Abs(bl))) / (float)(block * block);
                peak = Mathf.Max(peak, difference);
                // Black smoke differs from the dark stage by 15-30 levels: there, but hard to see.
                if (difference > 30f) seen += Mathf.Min(1f, (difference - 25f) / 55f);
                else if (difference > 12f) seen += 0.01f;
            }
            // A big black cloud is dim all over: its size does not make it visible.
            return seen / (width / block * (height / block)) * (peak < 50f ? 0.1f : 1f);
        }

        public int Width { get; }
        public int Height { get; }

        /// <summary>Renders the stage without the effect: the poster is the frame that differs most from it.</summary>
        public void CaptureEmptyStage()
        {
            Render();
            empty ??= new byte[frame.Length];
            Buffer.BlockCopy(frame, 0, empty, 0, frame.Length);
        }

        /// <summary>Renders one frame; the returned buffer is reused by the next call.</summary>
        public byte[] Grab()
        {
            Render();
            var score = Visibility(frame, empty);
            if (score > bestScore)
            {
                bestScore = score;
                best ??= new byte[frame.Length];
                Buffer.BlockCopy(frame, 0, best, 0, frame.Length);
                bestEmpty ??= new byte[frame.Length];
                Buffer.BlockCopy(empty, 0, bestEmpty, 0, empty.Length);
            }
            return frame;
        }

        void Render()
        {
            camera.targetTexture = target;
            camera.Render();
            var previous = RenderTexture.active;
            RenderTexture.active = target;
            readback.ReadPixels(new Rect(0, 0, Width, Height), 0, 0, false);
            RenderTexture.active = previous;
            camera.targetTexture = null;
            readback.GetRawTextureData<byte>().CopyTo(frame);
        }

        /// <summary>Writes the most visible frame as a full-size PNG.</summary>
        public void SaveBest(string path)
        {
            readback.LoadRawTextureData(best ?? frame);
            readback.Apply(false);
            File.WriteAllBytes(path, readback.EncodeToPNG());
        }

        /// <summary>
        /// How much of the picture the effect changes, light or dark, sampled on a
        /// sparse grid: the difference from the empty stage (or from the background).
        /// </summary>
        static float Visibility(byte[] rgba, byte[] emptyStage)
        {
            Color32 bg = LabSettings.Background;
            var sum = 0f;
            for (var i = 0; i < rgba.Length; i += 4 * 7)
            {
                int r0 = emptyStage?[i] ?? bg.r, g0 = emptyStage?[i + 1] ?? bg.g, b0 = emptyStage?[i + 2] ?? bg.b;
                var d = Math.Abs(rgba[i] - r0) + Math.Abs(rgba[i + 1] - g0) + Math.Abs(rgba[i + 2] - b0);
                if (d > 12) sum += d;
            }
            return sum;
        }

        public void Dispose()
        {
            target.Release();
            UnityEngine.Object.DestroyImmediate(target);
            UnityEngine.Object.DestroyImmediate(readback);
        }
    }
}
