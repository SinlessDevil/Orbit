using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEngine;

namespace Lab
{
    /// <summary>
    /// The pipeline label of prefabs without recording them again:
    /// -executeMethod Lab.LabRelabel.Run -labList prefabs.txt -labOut labels.tsv (prefab, label, missing materials).
    /// </summary>
    public static class LabRelabel
    {
        public static void Run()
        {
            var args = Environment.GetCommandLineArgs();
            string Arg(string name) => args[Array.IndexOf(args, name) + 1];
            var lines = new List<string>();
            var shaders = new SortedDictionary<string, string>(StringComparer.Ordinal);
            var n = 0;
            foreach (var path in File.ReadAllLines(Arg("-labList")).Where(l => l.Length > 0))
            {
                var prefab = AssetDatabase.LoadAssetAtPath<GameObject>(path);
                if (prefab == null) { lines.Add($"{path}\t\t"); continue; }
                // The same materials LabEffect.Materials gives for a recording.
                var materials = prefab.GetComponentsInChildren<Renderer>(true)
                    .SelectMany(r => r is ParticleSystemRenderer p ? r.sharedMaterials.Append(p.trailMaterial) : r.sharedMaterials)
                    .Where(m => m != null).Distinct().ToList();
                var result = LabPipelineProbe.Probe(materials);
                lines.Add($"{path}\t{result.Label}\t{string.Join(", ", result.Missing)}");
                foreach (var m in materials)
                    if (!shaders.ContainsKey(m.shader.name))
                        shaders[m.shader.name] = LabPipelineProbe.Probe(new[] { m }).Label + "\t" + LabPipelineProbe.Describe(m.shader);
                if (++n % 200 == 0) EditorUtility.UnloadUnusedAssetsImmediate(true);
            }
            File.WriteAllLines(Arg("-labOut"), lines);
            File.WriteAllLines(Arg("-labOut") + ".shaders.tsv", shaders.Select(s => s.Key + "\t" + s.Value));
            EditorApplication.Exit(0);
        }
    }
}
