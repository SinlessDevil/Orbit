using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.RegularExpressions;

namespace Lab
{
    /// <summary>
    /// Folds variants of one effect into one library item: "CFXR Flame (calm)"
    /// next to "CFXR Flame", "Thick Blue Smoke" next to "Thick Black Smoke",
    /// "Fireball 01 Mobile" next to "Fireball 01". A variant differs only by a
    /// part in brackets at the end of its name or by variant words (colors,
    /// sizes, Mobile) in its name or folder ("Variants", "Mobile" folders).
    /// </summary>
    public static class LabGrouping
    {
        public sealed class Member
        {
            public string Prefab;      // project path
            public string Qualifier;   // "" for the plain one, else e.g. "calm, fine" or "Blue"
        }

        public sealed class Group
        {
            public string Name;
            public string Folder;      // normalized folder key, for telling same-named groups apart
            public List<Member> Members = new();
        }

        static readonly string[] DefaultWords =
        {
            "red", "blue", "green", "yellow", "orange", "purple", "violet", "pink", "rose", "white", "black",
            "cyan", "magenta", "gold", "golden", "silver", "gray", "grey", "brown", "lime", "teal", "mix",
            "multicolor", "rainbow", "big", "medium", "small", "large", "mobile",
        };
        static readonly string[] Showy = { "mix", "multicolor", "rainbow" };
        static readonly HashSet<string> VariantFolders = new(StringComparer.OrdinalIgnoreCase)
            { "variants", "variant", "color variants", "colour variants" };
        static readonly Regex Bracket = new(@"^(.*?)\s*\(([^()]*)\)\s*$");
        static readonly Regex CamelBreak = new("(?<=[a-z])(?=[A-Z])|(?<=[A-Za-z])(?=[0-9])|(?<=[0-9])(?=[A-Za-z])");

        public static List<Group> Of(IEnumerable<string> prefabs, IEnumerable<string> extraWords, bool splitCamel,
            IEnumerable<string> renames = null)
        {
            var words = new HashSet<string>(DefaultWords.Concat(extraWords ?? Array.Empty<string>()),
                StringComparer.OrdinalIgnoreCase);
            var replace = (renames ?? Array.Empty<string>())
                .Select(r => r.Split(new[] { "=>" }, 2, StringSplitOptions.None))
                .Where(r => r.Length == 2 && r[0].Length > 0).ToList();
            string Renamed(string text) => replace.Aggregate(text, (t, r) => t.Replace(r[0], r[1]));
            var byKey = new Dictionary<string, (Group group, List<string> baseTokens)>();
            foreach (var prefab in prefabs.OrderBy(p => p, StringComparer.Ordinal))
            {
                var name = Renamed(Path.GetFileNameWithoutExtension(prefab));
                var bracket = Bracket.Match(name);
                var main = bracket.Success ? bracket.Groups[1].Value : name;
                var tokens = Tokens(main, splitCamel);
                var baseTokens = tokens.Where(t => !words.Contains(t)).ToList();
                var variantTokens = tokens.Where(t => words.Contains(t)).ToList();
                if (baseTokens.Count == 0) { baseTokens = tokens; variantTokens.Clear(); }
                var qualifier = string.Join(" ",
                    new[] { bracket.Success ? bracket.Groups[2].Value.Trim() : "" }.Concat(variantTokens)
                        .Where(s => s.Length > 0));
                var folder = FolderKey(Renamed(Path.GetDirectoryName(prefab)!.Replace('\\', '/')), words);
                var key = (folder + "|" + string.Join(" ", baseTokens)).ToLowerInvariant();
                if (!byKey.TryGetValue(key, out var entry))
                    byKey[key] = entry = (new Group { Folder = folder }, baseTokens);
                entry.group.Members.Add(new Member { Prefab = prefab, Qualifier = qualifier });
            }

            var groups = new List<Group>();
            foreach (var (group, baseTokens) in byKey.Values)
            {
                // The plain one leads; else a colorful one, never black (it vanishes on the dark preview).
                group.Members = group.Members
                    .OrderBy(m => m.Qualifier.Length == 0 ? 0
                        : Showy.Any(w => m.Qualifier.IndexOf(w, StringComparison.OrdinalIgnoreCase) >= 0) ? 1
                        : m.Qualifier.IndexOf("black", StringComparison.OrdinalIgnoreCase) >= 0 ? 3 : 2)
                    .ThenBy(m => m.Qualifier, StringComparer.OrdinalIgnoreCase)
                    .ToList();
                var first = group.Members[0];
                group.Name = first.Qualifier.Length == 0 || group.Members.Count == 1
                    ? Path.GetFileNameWithoutExtension(first.Prefab)
                    : string.Join(" ", baseTokens);
                groups.Add(group);
            }
            Disambiguate(groups);
            return groups.OrderBy(g => g.Name, StringComparer.OrdinalIgnoreCase).ToList();
        }

        static List<string> Tokens(string text, bool splitCamel)
        {
            var parts = Regex.Split(text, @"[\s_\-]+").Where(p => p.Length > 0);
            if (splitCamel) parts = parts.SelectMany(p => CamelBreak.Split(p)).Where(p => p.Length > 0);
            return parts.ToList();
        }

        static string FolderKey(string folder, HashSet<string> words)
        {
            var segments = new List<string>();
            foreach (var segment in folder.Split('/'))
            {
                if (VariantFolders.Contains(segment)) continue;
                var kept = Tokens(segment, false).Where(t => !words.Contains(t)).ToList();
                if (kept.Count > 0) segments.Add(string.Join(" ", kept));
            }
            return string.Join("/", segments);
        }

        /// <summary>Same names in different folders get the folder that tells them apart.</summary>
        static void Disambiguate(List<Group> groups)
        {
            foreach (var same in groups.GroupBy(g => g.Name, StringComparer.OrdinalIgnoreCase).Where(s => s.Count() > 1))
            {
                var list = same.ToList();
                var split = list.Select(g => g.Folder.Split('/')).ToList();
                var index = 0;
                while (split.All(s => s.Length > index) && split.Select(s => s[index]).Distinct().Count() == 1) index++;
                for (var i = 0; i < list.Count; i++)
                {
                    var tag = split[i].Length > index ? split[i][index] : (i + 1).ToString();
                    list[i].Name += $" ({tag})";
                }
            }
        }
    }
}
