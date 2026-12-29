using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.RegularExpressions;
using UnityEditor;

namespace Lab
{
    /// <summary>
    /// Every project file a prefab needs to work in another project. Unity's own
    /// dependency list misses what code and shaders pull in by name, so this adds:
    /// the other scripts of a script's folder and its assembly definition (partial
    /// classes, helper types), files a shader #includes, and assets a shader graph
    /// refers to by GUID.
    /// </summary>
    public static class LabDependencies
    {
        static readonly Regex Include = new(@"#include(?:_with_pragmas)?\s+""([^""]+)""", RegexOptions.Compiled);
        static readonly Regex GuidRef = new(@"""?guid""?\s*:\s*""?([0-9a-f]{32})", RegexOptions.Compiled);

        public static SortedSet<string> Of(string prefabPath)
        {
            var result = new SortedSet<string>(StringComparer.Ordinal);
            var queue = new Queue<string>();
            void Add(string path)
            {
                if (Accept(path) && result.Add(path)) queue.Enqueue(path);
            }

            foreach (var path in AssetDatabase.GetDependencies(prefabPath, true)) Add(path);
            while (queue.Count > 0)
            {
                var path = queue.Dequeue();
                foreach (var more in AssetDatabase.GetDependencies(path, true)) Add(more);
                switch (Path.GetExtension(path).ToLowerInvariant())
                {
                    case ".cs":
                        foreach (var more in ScriptCompanions(path)) Add(more);
                        break;
                    case ".shader":
                    case ".cginc":
                    case ".hlsl":
                    case ".glslinc":
                    case ".compute":
                        foreach (var more in Includes(path)) Add(more);
                        break;
                    case ".shadergraph":
                    case ".shadersubgraph":
                        foreach (var more in GuidReferences(path)) Add(more);
                        break;
                }
            }
            return result;
        }

        static bool Accept(string path) =>
            path.StartsWith("Assets/", StringComparison.Ordinal) &&
            !path.StartsWith("Assets/Lab/", StringComparison.Ordinal) &&
            !path.EndsWith(".unity", StringComparison.OrdinalIgnoreCase) &&
            File.Exists(path);

        /// <summary>Scripts next to this one, and the assembly definition that compiles them.</summary>
        static IEnumerable<string> ScriptCompanions(string script)
        {
            var folder = Path.GetDirectoryName(script)!.Replace('\\', '/');
            foreach (var file in Directory.GetFiles(folder, "*.cs", SearchOption.TopDirectoryOnly))
                yield return file.Replace('\\', '/');
            for (var dir = folder; dir != null && dir.StartsWith("Assets/"); dir = Path.GetDirectoryName(dir)?.Replace('\\', '/'))
            {
                var definitions = Directory.GetFiles(dir, "*.asmdef").Concat(Directory.GetFiles(dir, "*.asmref")).ToArray();
                if (definitions.Length == 0) continue;
                foreach (var d in definitions) yield return d.Replace('\\', '/');
                yield break;
            }
        }

        static IEnumerable<string> Includes(string shader)
        {
            var folder = Path.GetDirectoryName(shader)!.Replace('\\', '/');
            foreach (Match m in Include.Matches(File.ReadAllText(shader)))
            {
                var name = m.Groups[1].Value.Replace('\\', '/');
                if (name.StartsWith("Packages/")) continue;
                var path = name.StartsWith("Assets/") ? name : Normalize(folder + "/" + name);
                if (path != null) yield return path;
            }
        }

        static IEnumerable<string> GuidReferences(string asset)
        {
            foreach (Match m in GuidRef.Matches(File.ReadAllText(asset)))
            {
                var path = AssetDatabase.GUIDToAssetPath(m.Groups[1].Value);
                if (!string.IsNullOrEmpty(path)) yield return path;
            }
        }

        /// <summary>Resolves "." and ".." in a project path, or null when it leaves Assets.</summary>
        static string Normalize(string path)
        {
            var parts = new List<string>();
            foreach (var part in path.Split('/'))
            {
                if (part == "." || part.Length == 0) continue;
                if (part == "..")
                {
                    if (parts.Count <= 1) return null;
                    parts.RemoveAt(parts.Count - 1);
                }
                else parts.Add(part);
            }
            return string.Join("/", parts);
        }
    }
}
