using System;
using System.Diagnostics;
using System.IO;
using System.Text;

namespace Lab
{
    /// <summary>
    /// Turns frames into the files Orbit shows, through ffmpeg (found on PATH or
    /// in the LAB_FFMPEG environment variable): a looping GIF with one palette
    /// for the whole clip, fed raw frames through a pipe, and a still poster.
    /// </summary>
    public static class LabEncoder
    {
        static string Ffmpeg => Environment.GetEnvironmentVariable("LAB_FFMPEG") is { Length: > 0 } custom
            ? custom
            : "ffmpeg";

        static string Scale => $"scale={LabSettings.Width}:{LabSettings.Height}:flags=lanczos";

        /// <summary>A GIF being written: send frames, then Finish.</summary>
        public sealed class GifStream : IDisposable
        {
            readonly Process process;
            readonly Stream input;
            readonly StringBuilder errors = new();
            bool finished;

            public GifStream(int width, int height, string output)
            {
                // Frames arrive bottom row first (Unity textures), hence vflip.
                var filter = $"vflip,{Scale},split[a][b];[a]palettegen=stats_mode=full[p];" +
                             "[b][p]paletteuse=dither=sierra2_4a:diff_mode=rectangle";
                // rgb0: what the effect wrote into alpha is dropped, or the GIF would have holes there.
                process = Start($"-y -f rawvideo -pix_fmt rgb0 -s {width}x{height} -framerate {LabSettings.Fps} " +
                                $"-i - -vf \"{filter}\" -loop 0 \"{output}\"", true);
                process.ErrorDataReceived += (_, e) => { if (e.Data != null) lock (errors) errors.AppendLine(e.Data); };
                process.BeginErrorReadLine();
                input = process.StandardInput.BaseStream;
            }

            public void Write(byte[] rgba) => input.Write(rgba, 0, rgba.Length);

            public void Finish()
            {
                finished = true;
                input.Close();
                process.WaitForExit();
                if (process.ExitCode != 0)
                    throw new InvalidOperationException($"ffmpeg failed ({process.ExitCode}): {errors}");
            }

            public void Dispose()
            {
                if (!finished)
                {
                    try { input.Close(); } catch (IOException) { }
                    if (!process.WaitForExit(10000)) process.Kill();
                }
                process.Dispose();
            }
        }

        public static void Poster(string frame, string output) => Run(
            $"-y -i \"{frame}\" -vf \"{Scale}\" -frames:v 1 -update 1 \"{output}\"");

        static Process Start(string arguments, bool stdin)
        {
            var start = new ProcessStartInfo(Ffmpeg, "-hide_banner -loglevel error " + arguments)
            {
                UseShellExecute = false,
                RedirectStandardInput = stdin,
                RedirectStandardError = true,
                CreateNoWindow = true,
            };
            return Process.Start(start) ?? throw new InvalidOperationException("ffmpeg did not start");
        }

        static void Run(string arguments)
        {
            using var process = Start(arguments, false);
            var errors = process.StandardError.ReadToEnd();
            process.WaitForExit();
            if (process.ExitCode != 0)
                throw new InvalidOperationException($"ffmpeg failed ({process.ExitCode}): {errors}");
        }
    }
}
