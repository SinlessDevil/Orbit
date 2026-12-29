using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.RegularExpressions;
using UnityEditor;
using UnityEngine;

namespace Lab
{
    /// <summary>One library item ready to be written: its recordings and files.</summary>
    public sealed class LabItem
    {
        public LabJob.Pack Pack;
        public string Name;
        public List<(LabGrouping.Member member, LabRecording recording, string gif, string poster)> Recorded = new();
        public SortedSet<string> Own = new(StringComparer.Ordinal);     // project paths
        public SortedSet<string> Shared = new(StringComparer.Ordinal);  // project paths, kept once in _Shared
    }

    /// <summary>
    /// Lays an item out in Orbit's library the way Orbit reads it:
    /// &lt;catalog&gt;/&lt;pack&gt;/&lt;name&gt;/ with the item's own files and their .meta,
    /// preview.gif, poster.png, variants/, and manifest.json written last (UTF-8,
    /// no BOM). Files several items use go once to &lt;catalog&gt;/_Shared/&lt;path&gt;.
    /// It only ever replaces folders it made itself (manifest with "lab").
    /// </summary>
    public static class LabLibraryWriter
    {
        public const string SharedFolder = "_Shared";
        const int LabVersion = 1;

        [Serializable]
        sealed class Existing
        {
            public string[] tags;
            public string note;
            public Mark lab;

            [Serializable]
            public sealed class Mark { public int version; }
        }

        public enum State { Free, MadeByLab, Foreign }

        public static string ItemFolder(string catalog, string pack, string name) =>
            Path.Combine(catalog, Segment(pack), Segment(name));

        public static State Inspect(string folder, out string[] tags, out string note)
        {
            tags = null;
            note = null;
            if (!Directory.Exists(folder)) return State.Free;
            var manifest = Path.Combine(folder, "manifest.json");
            if (!File.Exists(manifest))
                return Directory.EnumerateFileSystemEntries(folder).Any() ? State.Foreign : State.Free;
            var existing = JsonUtility.FromJson<Existing>(File.ReadAllText(manifest));
            if (existing?.lab == null || existing.lab.version <= 0) return State.Foreign;
            tags = existing.tags;
            note = existing.note;
            return State.MadeByLab;
        }

        /// <summary>The GUID of a file already in _Shared, read from its .meta, or null.</summary>
        public static string SharedGuid(string catalog, string projectPath)
        {
            var meta = Path.Combine(catalog, SharedFolder, SharedPath(projectPath)) + ".meta";
            if (!File.Exists(meta)) return null;
            return Regex.Match(File.ReadAllText(meta), @"^guid:\s*([0-9a-f]{32})", RegexOptions.Multiline).Groups[1].Value;
        }

        /// <summary>Where a shared file lives below _Shared: its project path without "Assets/".</summary>
        public static string SharedPath(string projectPath) => projectPath.Substring("Assets/".Length);

        public static void Write(string catalog, LabItem item, string[] keepTags, string keepNote)
        {
            var folder = ItemFolder(catalog, item.Pack.name, item.Name);
            if (Directory.Exists(folder)) Directory.Delete(folder, true);
            Directory.CreateDirectory(folder);

            // Shared files: copied once; a file already there with another GUID stays the item's own.
            foreach (var path in item.Shared.ToList())
            {
                var guid = AssetDatabase.AssetPathToGUID(path);
                var there = SharedGuid(catalog, path);
                if (there == null) CopyWithMeta(path, Path.Combine(catalog, SharedFolder, SharedPath(path)));
                else if (there != guid)
                {
                    Debug.LogWarning($"[Lab] _Shared already holds {SharedPath(path)} with another GUID; {item.Name} keeps its own copy");
                    item.Shared.Remove(path);
                    item.Own.Add(path);
                }
            }

            var root = CommonFolder(item.Own);
            string Relative(string path) => root.Length == 0 ? path : path.Substring(root.Length + 1);
            foreach (var path in item.Own)
                CopyWithMeta(path, Path.Combine(folder, Relative(path)));

            var media = new List<(string preview, string poster)>();
            for (var i = 0; i < item.Recorded.Count; i++)
            {
                var (member, _, gif, poster) = item.Recorded[i];
                var name = i == 0 ? "" : $"variants/{i:00} {Segment(member.Qualifier.Length > 0 ? member.Qualifier : "variant")}";
                var previewFile = i == 0 ? "preview.gif" : name + ".gif";
                var posterFile = i == 0 ? "poster.png" : name + ".png";
                Directory.CreateDirectory(Path.GetDirectoryName(Path.Combine(folder, previewFile))!);
                File.Copy(gif, Path.Combine(folder, previewFile), true);
                File.Copy(poster, Path.Combine(folder, posterFile), true);
                media.Add((previewFile, posterFile));
            }

            var main = item.Recorded[0];
            var rec = main.recording;
            var tags = keepTags is { Length: > 0 } ? keepTags.ToList() : LabTags.Guess(main.member.Prefab, rec.Traits.Ui);
            var manifest = new LabJson.Obj
            {
                { "format", 1 },
                { "name", item.Name },
                { "pack", Empty(item.Pack.name) },
                { "packVersion", Empty(item.Pack.version) },
                { "source", Empty(item.Pack.source) },
                { "prefab", Relative(main.member.Prefab) },
                { "pipeline", rec.Pipeline.Label },
                { "duration", rec.Duration },
                { "loop", rec.Loop },
                { "movesByScript", item.Recorded.Any(r => r.recording.Traits.MovesByScript) ? (object)true : null },
                { "ui", rec.Traits.Ui ? (object)true : null },
                { "tags", tags.Count > 0 ? (object)tags : null },
                { "note", Empty(keepNote ?? Note(item)) },
                { "preview", media[0].preview },
                { "poster", media[0].poster },
                { "variants", item.Recorded.Count > 1 ? (object)Variants(item, media, Relative) : null },
                { "files", Files(item, Relative) },
                { "shaders", LabShaders.Manifest(item.Own.Concat(item.Shared), p =>
                    item.Own.Contains(p) ? (Relative(p), false)
                    : item.Shared.Contains(p) ? (SharedPath(p), true)
                    : null) },
                { "lab", new LabJson.Obj
                    {
                        { "version", LabVersion },
                        { "recorded", DateTime.Now.ToString("yyyy-MM-dd") },
                        { "prefabs", item.Recorded.Select(r => r.member.Prefab).ToList() },
                    }
                },
            };
            LabJson.Save(Path.Combine(folder, "manifest.json"), manifest);
        }

        static List<object> Variants(LabItem item, List<(string preview, string poster)> media, Func<string, string> relative) =>
            item.Recorded.Select((r, i) => (object)new LabJson.Obj
            {
                { "name", r.member.Qualifier.Length > 0 ? Truncate(r.member.Qualifier, 120) : "Основной" },
                { "prefab", relative(r.member.Prefab) },
                { "preview", media[i].preview },
                { "poster", media[i].poster },
            }).ToList();

        static List<object> Files(LabItem item, Func<string, string> relative)
        {
            var files = new List<object>();
            foreach (var path in item.Own)
                files.Add(FileEntry(relative(path), path, false));
            foreach (var path in item.Shared)
                files.Add(FileEntry(SharedPath(path), path, true));
            return files;
        }

        static LabJson.Obj FileEntry(string path, string projectPath, bool shared) => new()
        {
            { "path", path },
            { "kind", Kind(path) },
            { "shared", shared ? (object)true : null },
            { "guid", AssetDatabase.AssetPathToGUID(projectPath) is { Length: 32 } g ? (object)g : null },
            { "size", new FileInfo(projectPath).Length },
        };

        /// <summary>A short Russian note with what the person should know before using it.</summary>
        static string Note(LabItem item)
        {
            var rec = item.Recorded[0].recording;
            var lines = new List<string>();
            var p = rec.Pipeline;
            if (p.Urp && p.Builtin) lines.Add("Материалы работают и в Built-in, и в URP.");
            else if (p.Builtin) lines.Add("Материалы под Built-in: в URP будут розовыми, нужна замена шейдеров.");
            else if (p.Urp) lines.Add("Материалы под URP: в Built-in не видны.");
            if (p.Missing.Count > 0) lines.Add("Нет шейдера у материалов: " + string.Join(", ", p.Missing) + ".");
            if (!p.Urp && !p.Builtin && p.Missing.Count == 0) lines.Add("Часть материалов не рисуется ни в URP, ни в Built-in.");
            if (rec.Traits.CollidesWithWorld) lines.Add("Частицы сталкиваются с миром: в сцене нужна земля с коллайдером.");
            if (item.Recorded.Any(r => r.recording.MovesOnPreview))
                lines.Add("Шлейф виден только в движении: на превью эффект летит по кругу.");
            if (item.Recorded.Any(r => r.recording.View.HasFlag(LabItemRecorder.View.Lift)))
                lines.Add("Частицы опускаются вниз от точки эффекта: на превью он поднят над полом.");
            if (item.Recorded.Any(r => r.recording.Chased))
                lines.Add("Летит быстро: на превью камера летит следом.");
            if (item.Recorded.Any(r => !r.recording.Chased && r.recording.View.HasFlag(LabItemRecorder.View.CloseUp)))
                lines.Add("На превью крупный план: целиком эффект больше.");
            if (item.Recorded.Any(r => r.recording.View.HasFlag(LabItemRecorder.View.Light)))
                lines.Add("Превью снято на светлом фоне: на тёмном эффект почти не виден.");
            var movers = item.Recorded.SelectMany(r => r.recording.Traits.Scripts).Distinct().ToList();
            if (item.Recorded.Any(r => r.recording.Traits.MovesByScript))
                lines.Add("Двигается скриптом (" + string.Join(", ", movers) + ")" +
                          (item.Recorded.Any(r => r.recording.MovesOnPreview) ? "." : ": на превью стоит на месте."));
            else if (movers.Count > 0) lines.Add("Скрипты: " + string.Join(", ", movers) + ".");
            if (item.Recorded.Any(r => r.recording.Traits.MissingScripts > 0))
                lines.Add("В префабе есть потерянные скрипты (Missing Script).");
            return string.Join("\n", lines);
        }

        static void CopyWithMeta(string projectPath, string target)
        {
            Directory.CreateDirectory(Path.GetDirectoryName(target)!);
            File.Copy(projectPath, target, true);
            File.Copy(projectPath + ".meta", target + ".meta", true);
        }

        static string Kind(string path) => Path.GetExtension(path).ToLowerInvariant() switch
        {
            ".prefab" => "prefab",
            ".mat" => "material",
            ".png" or ".tga" or ".psd" or ".tif" or ".tiff" or ".jpg" or ".jpeg" or ".exr" or ".hdr" => "texture",
            ".fbx" or ".obj" or ".blend" or ".mesh" => "mesh",
            ".shader" or ".shadergraph" or ".shadersubgraph" or ".hlsl" or ".cginc" or ".compute" => "shader",
            ".cs" => "script",
            _ => "other",
        };

        static string Empty(string text) => string.IsNullOrWhiteSpace(text) ? null : text.Trim();

        static string Truncate(string text, int max) => text.Length <= max ? text : text.Substring(0, max).TrimEnd();

        /// <summary>A folder name Orbit accepts: no reserved characters, no leading "." or "_".</summary>
        public static string Segment(string title)
        {
            var name = Regex.Replace(title ?? "", @"[\\/:*?""<>|\x00-\x1f]", "-");
            name = Regex.Replace(name, @"\s+", " ").Trim().TrimStart('.', '_').TrimEnd('.', ' ');
            if (name.Length > 80) name = name.Substring(0, 80).TrimEnd('.', ' ');
            if (name.Length == 0 || Regex.IsMatch(name, @"^(con|prn|aux|nul|com\d|lpt\d)$", RegexOptions.IgnoreCase))
                name = "item " + name;
            return name;
        }

        /// <summary>The deepest folder that holds every file.</summary>
        static string CommonFolder(IEnumerable<string> files)
        {
            var parts = files.Select(f => f.Split('/').SkipLast(1).ToArray()).ToList();
            if (parts.Count == 0) return "";
            var common = new List<string>();
            for (var i = 0; parts.All(p => p.Length > i) && parts.Select(p => p[i]).Distinct().Count() == 1; i++)
                common.Add(parts[0][i]);
            return string.Join("/", common);
        }
    }
}
