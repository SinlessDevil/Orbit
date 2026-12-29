using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEngine;

namespace Lab
{
    /// <summary>
    /// Which shaders an item's materials use and where each comes from, for the
    /// manifest's "shaders" list: built into Unity (nothing to copy), a file the
    /// item lists, a package (URP, HDRP…) or missing. An agent putting the item
    /// into a project then knows without opening the .mat files.
    ///
    /// Batchmode, to fill the list for items already in the library:
    ///   Unity.exe -batchmode -quit -projectPath &lt;lab&gt; -executeMethod Lab.LabShaders.Run
    ///     -labShaderQuery &lt;material GUIDs, one per line&gt; -labShaderOut &lt;result.json&gt;
    /// </summary>
    public static class LabShaders
    {
        public sealed class Info
        {
            public string Name;
            public string Source; // builtin | file | package | missing
            public string ShaderPath;
            public string ShaderGuid;
        }

        public static Info Of(Material material)
        {
            var shader = material != null ? material.shader : null;
            if (shader == null || shader.name == "Hidden/InternalErrorShader")
                return new Info { Name = "Hidden/InternalErrorShader", Source = "missing", ShaderPath = "" };
            var path = AssetDatabase.GetAssetPath(shader) ?? "";
            var source = path.StartsWith("Assets/") ? "file"
                : path.StartsWith("Packages/") ? "package"
                : "builtin"; // Resources/unity_builtin_extra, Library/unity default resources
            var guid = source == "builtin" ? "" : AssetDatabase.AssetPathToGUID(path);
            return new Info { Name = shader.name, Source = source, ShaderPath = path, ShaderGuid = guid };
        }

        /// <summary>
        /// Manifest entries for the materials among an item's files, one per shader.
        /// <paramref name="inItem"/> gives a project path's place in the files list
        /// (its manifest path and whether it is shared), or null if the item lacks it.
        /// </summary>
        public static List<object> Manifest(IEnumerable<string> files, Func<string, (string path, bool shared)?> inItem)
        {
            var entries = new List<object>();
            var seen = new HashSet<string>();
            foreach (var file in files.Where(f => f.EndsWith(".mat", StringComparison.OrdinalIgnoreCase)).OrderBy(f => f, StringComparer.Ordinal))
            {
                var info = Of(AssetDatabase.LoadAssetAtPath<Material>(file));
                if (!seen.Add(info.Name + "|" + info.Source + "|" + info.ShaderPath)) continue;
                var place = info.Source == "file" ? inItem(info.ShaderPath) : null;
                var source = info.Source == "file" && place == null ? "missing" : info.Source;
                if (source == "missing" && info.Source == "file")
                    Debug.LogWarning($"[Lab] {file} uses {info.ShaderPath}, which the item does not list");
                entries.Add(new LabJson.Obj
                {
                    { "name", info.Name },
                    { "source", source },
                    { "path", place?.path },
                    { "shared", place is { shared: true } ? (object)true : null },
                });
            }
            return entries;
        }

        public static void Run()
        {
            var args = Environment.GetCommandLineArgs();
            string Arg(string name)
            {
                var i = Array.IndexOf(args, name);
                return i >= 0 && i + 1 < args.Length ? args[i + 1] : throw new ArgumentException(name + " <file> is required");
            }
            var result = new LabJson.Obj();
            var unknown = 0;
            foreach (var guid in File.ReadAllLines(Arg("-labShaderQuery")).Select(l => l.Trim()).Where(l => l.Length == 32).Distinct())
            {
                var path = AssetDatabase.GUIDToAssetPath(guid);
                var material = path.Length > 0 ? AssetDatabase.LoadAssetAtPath<Material>(path) : null;
                if (material == null) { unknown++; continue; }
                var info = Of(material);
                result.Add(guid, new LabJson.Obj
                {
                    { "material", path },
                    { "name", info.Name },
                    { "source", info.Source },
                    { "shaderPath", info.ShaderPath },
                    { "shaderGuid", string.IsNullOrEmpty(info.ShaderGuid) ? null : info.ShaderGuid },
                });
            }
            LabJson.Save(Arg("-labShaderOut"), result);
            Debug.Log($"[Lab] shaders: {result.Count} materials described, {unknown} not in the lab");
            if (Application.isBatchMode) EditorApplication.Exit(0);
        }
    }
}
