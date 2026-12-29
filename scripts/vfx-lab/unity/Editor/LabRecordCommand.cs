using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEngine;

namespace Lab
{
    /// <summary>
    /// Records previews only, to try the look on a few prefabs without touching
    /// the library: &lt;out&gt;/&lt;prefab name&gt;/preview.gif + poster.png.
    ///
    /// Batchmode (the project must be closed in the editor):
    ///   Unity.exe -batchmode -quit -projectPath &lt;lab&gt; -executeMethod Lab.LabRecordCommand.Run
    ///     -labPrefab "Assets/Pack/Prefabs/X.prefab" | "Assets/Pack/Prefabs"  [-labOut "D:/out"]
    /// In the editor: select prefabs or a folder, menu Lab/Record Selected.
    /// To fill the library use LabJobCommand.
    /// </summary>
    public static class LabRecordCommand
    {
        public static void Run()
        {
            var args = Environment.GetCommandLineArgs();
            var target = Arg(args, "-labPrefab") ?? throw new ArgumentException("-labPrefab is required");
            var failed = RecordAll(Prefabs(target), Arg(args, "-labOut") ?? DefaultOutput);
            if (Application.isBatchMode) EditorApplication.Exit(failed == 0 ? 0 : 1);
        }

        [MenuItem("Lab/Record Selected")]
        static void RecordSelected()
        {
            var paths = Selection.assetGUIDs.Select(AssetDatabase.GUIDToAssetPath).SelectMany(Prefabs).Distinct();
            RecordAll(paths, DefaultOutput);
            EditorUtility.RevealInFinder(DefaultOutput);
        }

        static string DefaultOutput => Path.GetFullPath(Path.Combine(Application.dataPath, "..", "Recordings"));

        static int RecordAll(IEnumerable<string> prefabs, string output)
        {
            var failed = 0;
            try
            {
                foreach (var path in prefabs)
                {
                    var folder = Path.Combine(output, Path.GetFileNameWithoutExtension(path));
                    try
                    {
                        var r = LabItemRecorder.Record(path, Path.Combine(folder, "preview.gif"),
                            Path.Combine(folder, "poster.png"));
                        Debug.Log($"[Lab] {path}: {r.Duration}s loop={r.Loop} pipeline={r.Pipeline.Label} " +
                                  $"shaders=[{string.Join(", ", r.Pipeline.Shaders)}] bounds={r.Bounds.min}..{r.Bounds.max} " +
                                  $"moves={r.Traits.MovesByScript} scripts=[{string.Join(", ", r.Traits.Scripts)}] " +
                                  $"deps={LabDependencies.Of(path).Count}");
                        foreach (var name in r.Pipeline.Shaders)
                            if (Shader.Find(name) is { } shader)
                                Debug.Log("[Lab]   " + LabPipelineProbe.Describe(shader));
                    }
                    catch (Exception e)
                    {
                        failed++;
                        Debug.LogError($"[Lab] {path}: {e}");
                    }
                }
            }
            finally
            {
                LabPipelineSwitch.Restore();
            }
            return failed;
        }

        /// <summary>A prefab path, or every prefab under a folder.</summary>
        static IEnumerable<string> Prefabs(string path)
        {
            if (!AssetDatabase.IsValidFolder(path)) return path.EndsWith(".prefab") ? new[] { path } : Array.Empty<string>();
            return AssetDatabase.FindAssets("t:Prefab", new[] { path })
                .Select(AssetDatabase.GUIDToAssetPath)
                .OrderBy(p => p);
        }

        static string Arg(string[] args, string name)
        {
            var i = Array.IndexOf(args, name);
            return i >= 0 && i + 1 < args.Length ? args[i + 1] : null;
        }
    }
}
