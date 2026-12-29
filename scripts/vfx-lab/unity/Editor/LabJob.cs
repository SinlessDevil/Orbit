using System;
using System.IO;
using UnityEngine;

namespace Lab
{
    /// <summary>
    /// What a library run records, read from a JSON file: the catalog folder to
    /// lay items out in, a work folder for temporary files and, per pack, its
    /// name, version, source and the prefabs that came with it.
    /// </summary>
    [Serializable]
    public sealed class LabJob
    {
        public string catalog;          // e.g. A:/MyWorkspace/data/library/VFX
        public string work;             // temporary recordings
        public bool skipExisting = true; // keep items an earlier run already laid out
        public bool planOnly;           // only write the plan (items and their variants) to the report
        public Pack[] packs;

        [Serializable]
        public sealed class Pack
        {
            public string name;
            public string version;
            public string source;
            public bool splitCamel;      // "ConfettiExplosionBlue" → Confetti Explosion + Blue
            public string[] variantWords; // extra words that only tell variants apart
            // "from=>to" text replacements in prefab names and folders, only for grouping:
            // "CFXM_=>CFX_Mobile_" makes CFXM_Hit the Mobile variant of CFX_Hit.
            public string[] renames;
            public string[] prefabs;     // project paths of the pack's effect prefabs
        }

        public static LabJob Load(string path)
        {
            var job = JsonUtility.FromJson<LabJob>(File.ReadAllText(path));
            if (job == null || string.IsNullOrEmpty(job.catalog) || job.packs == null)
                throw new ArgumentException($"{path}: catalog and packs are required");
            if (!Directory.Exists(job.catalog))
                throw new ArgumentException($"catalog folder not found: {job.catalog}");
            if (string.IsNullOrEmpty(job.work))
                job.work = Path.Combine(Path.GetTempPath(), "lab-work");
            return job;
        }
    }
}
