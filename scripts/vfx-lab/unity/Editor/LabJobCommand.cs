using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEngine;

namespace Lab
{
    /// <summary>
    /// Fills a library catalog from a job file: groups each pack's prefabs into
    /// items with variants, finds every file they need, decides which files are
    /// shared by several items, records each prefab and lays the items out.
    /// All packs go in one run so files shared across packs are found.
    ///
    /// Batchmode (the lab must be closed in the editor):
    ///   Unity.exe -batchmode -quit -projectPath &lt;lab&gt; -executeMethod Lab.LabJobCommand.Run -labJob &lt;job.json&gt;
    /// Re-running continues where it stopped (items already laid out are kept).
    /// </summary>
    public static class LabJobCommand
    {
        sealed class Plan
        {
            public LabJob.Pack Pack;
            public string Name;
            public List<LabGrouping.Member> Members = new();
            public Dictionary<string, SortedSet<string>> Deps = new(); // member prefab → files
            public IEnumerable<string> AllDeps => Deps.Values.SelectMany(d => d);
        }

        public static void Run()
        {
            var args = Environment.GetCommandLineArgs();
            var i = Array.IndexOf(args, "-labJob");
            if (i < 0 || i + 1 >= args.Length) throw new ArgumentException("-labJob <file> is required");
            var failed = Execute(LabJob.Load(args[i + 1]));
            if (Application.isBatchMode) EditorApplication.Exit(failed ? 1 : 0);
        }

        public static bool Execute(LabJob job)
        {
            var log = new LabJobLog(Path.Combine(job.work, "report.txt"));
            try
            {
                var plans = PlanAll(job, log);
                MergePrefabVariants(plans, log);
                var shared = SharedFiles(job, plans);
                log.Line($"{plans.Count} items, {plans.Sum(p => p.Members.Count)} prefabs, {shared.Count} shared files");
                if (job.planOnly)
                {
                    foreach (var p in plans)
                        log.Line($"PLAN {p.Pack.name} / {p.Name}: {string.Join(" | ", p.Members.Select(m => m.Qualifier.Length > 0 ? m.Qualifier : "-"))}");
                    return false;
                }
                for (var n = 0; n < plans.Count; n++)
                {
                    log.Line($"[{n + 1}/{plans.Count}] {plans[n].Pack.name} / {plans[n].Name}");
                    Produce(job, plans[n], shared, Path.Combine(job.work, "items", n.ToString()), log);
                    if (n % 10 == 9)
                    {
                        EditorUtility.UnloadUnusedAssetsImmediate(true);
                        GC.Collect();
                    }
                }
            }
            catch (Exception e)
            {
                log.Failed++;
                log.Line("RUN FAILED: " + e);
            }
            finally
            {
                LabPipelineSwitch.Restore();
                log.Summary();
            }
            return log.Failed > 0;
        }

        static List<Plan> PlanAll(LabJob job, LabJobLog log)
        {
            var plans = new List<Plan>();
            foreach (var pack in job.packs)
            {
                var present = pack.prefabs.Where(p =>
                {
                    if (File.Exists(p)) return true;
                    log.Line($"missing in the lab: {p}");
                    return false;
                }).ToList();
                foreach (var group in LabGrouping.Of(present, pack.variantWords, pack.splitCamel, pack.renames))
                {
                    var plan = new Plan { Pack = pack, Name = group.Name, Members = group.Members };
                    foreach (var m in group.Members) plan.Deps[m.Prefab] = LabDependencies.Of(m.Prefab);
                    plans.Add(plan);
                }
            }
            return plans;
        }

        /// <summary>
        /// An item whose prefab is a Prefab Variant of another item's prefab (made
        /// with Create > Prefab Variant) becomes one more variant of that item. A
        /// prefab merely nested inside another (a screen distortion ring inside an
        /// explosion) is a building block, not a variant: both stay separate items.
        /// </summary>
        static void MergePrefabVariants(List<Plan> plans, LabJobLog log)
        {
            var bases = plans.SelectMany(p => p.Members).ToDictionary(m => m.Prefab, m => VariantBase(m.Prefab));
            for (var changed = true; changed;)
            {
                changed = false;
                var owner = new Dictionary<string, Plan>();
                foreach (var plan in plans)
                    foreach (var m in plan.Members) owner[m.Prefab] = plan;
                foreach (var plan in plans)
                {
                    var target = plan.Members
                        .Select(m => bases[m.Prefab] is { } b && owner.TryGetValue(b, out var o) ? o : null)
                        .FirstOrDefault(o => o != null && o != plan);
                    if (target == null) continue;
                    log.Line($"{plan.Name} is built on {target.Name}: becomes its variant");
                    var mainName = Path.GetFileNameWithoutExtension(target.Members[0].Prefab);
                    foreach (var m in plan.Members)
                    {
                        target.Members.Add(new LabGrouping.Member
                            { Prefab = m.Prefab, Qualifier = Difference(Path.GetFileNameWithoutExtension(m.Prefab), mainName) });
                        target.Deps[m.Prefab] = plan.Deps[m.Prefab];
                    }
                    // "Smoke (Black)" with Gray and White variants is shown as "Smoke".
                    var mainQualifier = target.Members[0].Qualifier;
                    if (mainQualifier.Length > 0 && target.Name.EndsWith($" ({mainQualifier})"))
                        target.Name = target.Name.Substring(0, target.Name.Length - mainQualifier.Length - 3);
                    plans.Remove(plan);
                    changed = true;
                    break;
                }
            }
        }

        /// <summary>
        /// A variant's label: its name without the words it shares with the main
        /// prefab's name ("Fireball B + Fire Trail" next to "Fireball A" → "B + Fire Trail").
        /// </summary>
        static string Difference(string name, string mainName)
        {
            var words = name.Split(' ');
            var main = mainName.Split(' ');
            var same = 0;
            while (same < words.Length && same < main.Length && words[same] == main[same]) same++;
            var rest = string.Join(" ", words.Skip(same)).Trim();
            if (rest.StartsWith("(") && rest.EndsWith(")") && rest.IndexOf(')') == rest.Length - 1)
                rest = rest.Substring(1, rest.Length - 2);
            return rest.Length > 0 ? rest : name;
        }

        /// <summary>The prefab a Prefab Variant is based on, or null for a regular prefab.</summary>
        static string VariantBase(string prefabPath)
        {
            var asset = AssetDatabase.LoadAssetAtPath<GameObject>(prefabPath);
            if (asset == null || PrefabUtility.GetPrefabAssetType(asset) != PrefabAssetType.Variant) return null;
            var source = PrefabUtility.GetCorrespondingObjectFromSource(asset);
            return source == null ? null : AssetDatabase.GetAssetPath(source);
        }

        /// <summary>Files more than one item needs, and files already kept in _Shared.</summary>
        static HashSet<string> SharedFiles(LabJob job, List<Plan> plans)
        {
            var uses = new Dictionary<string, int>();
            foreach (var plan in plans)
                foreach (var file in plan.AllDeps.Distinct())
                    uses[file] = uses.TryGetValue(file, out var n) ? n + 1 : 1;
            var memberPrefabs = new HashSet<string>(plans.SelectMany(p => p.Members.Select(m => m.Prefab)));
            return new HashSet<string>(uses.Keys.Where(file =>
                !memberPrefabs.Contains(file) &&
                (uses[file] > 1 || LabLibraryWriter.SharedGuid(job.catalog, file) == AssetDatabase.AssetPathToGUID(file))));
        }

        static void Produce(LabJob job, Plan plan, HashSet<string> shared, string work, LabJobLog log)
        {
            var folder = LabLibraryWriter.ItemFolder(job.catalog, plan.Pack.name, plan.Name);
            var state = LabLibraryWriter.Inspect(folder, out var tags, out var note);
            if (state == LabLibraryWriter.State.Foreign)
            {
                log.Skipped++;
                log.Line($"  skipped: {folder} exists and was not made by the lab");
                return;
            }
            if (state == LabLibraryWriter.State.MadeByLab && job.skipExisting)
            {
                log.Existing++;
                return;
            }

            var item = new LabItem { Pack = plan.Pack, Name = plan.Name };
            for (var k = 0; k < plan.Members.Count; k++)
            {
                var member = plan.Members[k];
                var gif = Path.Combine(work, k + ".gif");
                var poster = Path.Combine(work, k + ".png");
                try
                {
                    var recording = LabItemRecorder.Record(member.Prefab, gif, poster);
                    item.Recorded.Add((member, recording, gif, poster));
                    log.Line($"  {Path.GetFileName(member.Prefab)}: {recording.Duration}s" +
                             $"{(recording.Loop ? " loop" : "")}, {recording.Pipeline.Label}");
                }
                catch (LabSkipException e)
                {
                    log.Line($"  {Path.GetFileName(member.Prefab)}: skipped, {e.Message}");
                }
                catch (Exception e)
                {
                    log.Failed++;
                    log.Line($"  {Path.GetFileName(member.Prefab)}: FAILED {e.Message}");
                    Debug.LogException(e);
                }
            }
            if (item.Recorded.Count == 0)
            {
                log.Skipped++;
                return;
            }

            foreach (var file in item.Recorded.SelectMany(r => plan.Deps[r.member.Prefab]))
                (shared.Contains(file) ? item.Shared : item.Own).Add(file);
            try
            {
                LabLibraryWriter.Write(job.catalog, item, tags, note);
                log.Written++;
            }
            catch (Exception e)
            {
                log.Failed++;
                log.Line($"  writing FAILED: {e.Message}");
                Debug.LogException(e);
            }
            finally
            {
                if (Directory.Exists(work)) Directory.Delete(work, true);
            }
        }
    }
}
