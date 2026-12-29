using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;
using UnityEngine;

namespace Lab
{
    /// <summary>
    /// Facts about a prefab that the library shows: whether a script moves it
    /// (a projectile flies in the game but stands still on the preview), whether
    /// it is made for a Canvas, whether its particles collide with the world and
    /// which scripts it carries.
    /// </summary>
    public sealed class LabTraits
    {
        public bool MovesByScript;
        public bool Ui;
        public bool CollidesWithWorld;
        public List<string> Scripts = new();
        public int MissingScripts;

        static readonly Regex Mover = new("(Move|Mover|Projectile|Bullet|Missile|Velocity)", RegexOptions.IgnoreCase);

        public static LabTraits Of(GameObject prefab)
        {
            var traits = new LabTraits
            {
                Ui = prefab.GetComponentsInChildren<RectTransform>(true).Any() ||
                     prefab.GetComponentInParent<Canvas>(true) != null,
                CollidesWithWorld = prefab.GetComponentsInChildren<ParticleSystem>(true)
                    .Any(ps => ps.collision.enabled && ps.collision.type == ParticleSystemCollisionType.World),
            };
            foreach (var behaviour in prefab.GetComponentsInChildren<MonoBehaviour>(true))
            {
                if (behaviour == null) continue;
                var name = behaviour.GetType().Name;
                if (!traits.Scripts.Contains(name)) traits.Scripts.Add(name);
                if (Mover.IsMatch(name) && !name.Contains("Shake")) traits.MovesByScript = true;
            }
            // GetComponentsInChildren skips missing scripts; count them separately.
            foreach (var t in prefab.GetComponentsInChildren<Transform>(true))
                traits.MissingScripts += UnityEditor.GameObjectUtility.GetMonoBehavioursWithMissingScriptCount(t.gameObject);
            return traits;
        }
    }
}
