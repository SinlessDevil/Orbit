using System;
using System.IO;
using System.Text;
using UnityEngine;

namespace Lab
{
    /// <summary>
    /// The run's report: every line goes to the Unity log and, flushed at once,
    /// to a text file that can be read while the run goes on.
    /// </summary>
    public sealed class LabJobLog
    {
        readonly string path;
        public int Written, Existing, Skipped, Failed;

        public LabJobLog(string path)
        {
            this.path = path;
            Directory.CreateDirectory(Path.GetDirectoryName(path)!);
            File.WriteAllText(path, $"Lab run {DateTime.Now:yyyy-MM-dd HH:mm:ss}\n", new UTF8Encoding(false));
        }

        public void Line(string text)
        {
            Debug.Log("[Lab] " + text);
            File.AppendAllText(path, $"{DateTime.Now:HH:mm:ss} {text}\n", new UTF8Encoding(false));
        }

        public void Summary() =>
            Line($"DONE: {Written} written, {Existing} already there, {Skipped} skipped, {Failed} failed");
    }
}
