using System.Collections.Generic;
using System.Linq;
using UnityEngine;

namespace Lab
{
    /// <summary>
    /// A prefab instance whose particle systems are driven by hand: reset to the
    /// start with a fixed seed, then stepped frame by frame, so the analysis pass
    /// and the recording pass see exactly the same particles.
    /// </summary>
    public sealed class LabEffect
    {
        public readonly GameObject Instance;
        readonly ParticleSystem[] all;
        readonly ParticleSystem[] roots;
        readonly ParticleSystemRenderer[] renderers;
        ParticleSystem.Particle[] buffer = new ParticleSystem.Particle[256];

        public LabEffect(GameObject prefab, int layer)
        {
            Instance = Object.Instantiate(prefab);
            Instance.name = prefab.name;
            Instance.transform.position = Vector3.zero;
            foreach (var t in Instance.GetComponentsInChildren<Transform>(true))
                t.gameObject.layer = layer;

            all = Instance.GetComponentsInChildren<ParticleSystem>(true);
            // A system driven as another one's sub-emitter must not play by itself.
            var subEmitters = new HashSet<ParticleSystem>();
            foreach (var ps in all)
            {
                var sub = ps.subEmitters;
                if (!sub.enabled) continue;
                for (var i = 0; i < sub.subEmittersCount; i++)
                    if (sub.GetSubEmitterSystem(i) is { } s) subEmitters.Add(s);
            }
            roots = all.Where(ps => !subEmitters.Contains(ps) &&
                                    (ps.transform.parent == null ||
                                     ps.transform.parent.GetComponentInParent<ParticleSystem>(true) == null))
                       .ToArray();
            renderers = Instance.GetComponentsInChildren<ParticleSystemRenderer>(true);

            foreach (var r in renderers) WithoutDepthFade(r);

            foreach (var ps in all)
            {
                ps.Stop(false, ParticleSystemStopBehavior.StopEmittingAndClear);
                ps.useAutoRandomSeed = false;
                ps.randomSeed = (uint)(OtherSeed ? LabSettings.OtherSeed : LabSettings.RandomSeed);
            }
            // Trails that emit by distance show nothing standing still: they can fly in a circle.
            trailOnly = new HashSet<ParticleSystem>(all.Where(IsTrailOnly));
            HasFlightTrail = trailOnly.Count > 0;
            CanMove = HasFlightTrail || all.Any(ps => ps.emission.enabled && Max(ps.emission.rateOverDistance) > 0f);
        }

        readonly HashSet<ParticleSystem> trailOnly;

        /// <summary>
        /// Soft particles of Particles/Standard shaders fade by the camera's depth texture. The lab
        /// has none, and there they fade out completely: the clip uses copies without that fade.
        /// </summary>
        void WithoutDepthFade(ParticleSystemRenderer r)
        {
            var materials = r.sharedMaterials;
            var changed = false;
            for (var i = 0; i < materials.Length; i++)
            {
                if (materials[i] == null || !materials[i].IsKeywordEnabled("_FADING_ON")) continue;
                materials[i] = new Material(materials[i]) { name = materials[i].name };
                materials[i].DisableKeyword("_FADING_ON");
                changed = true;
            }
            if (changed) r.sharedMaterials = materials;
        }

        /// <summary>Where the biggest particle drawn now is: what the camera follows in a chase.</summary>
        public bool TryAnchor(out Vector3 position)
        {
            anchorPoints.Clear();
            CollectPoints(anchorPoints);
            position = Vector3.zero;
            var biggest = -1f;
            for (var i = 0; i + 1 < anchorPoints.Count; i += 2)
            {
                var size = anchorPoints[i].x - anchorPoints[i + 1].x;
                if (size <= biggest) continue;
                biggest = size;
                position = (anchorPoints[i] + anchorPoints[i + 1]) * 0.5f;
            }
            return biggest >= 0f;
        }
        readonly List<Vector3> anchorPoints = new();

        /// <summary>It carries a trail that is drawn only behind something that flies (an arrow, a projectile).</summary>
        public readonly bool HasFlightTrail;

        /// <summary>
        /// A particle that is not drawn itself and stays where it is born: only its trail shows,
        /// and only when the whole effect moves.
        /// </summary>
        static bool IsTrailOnly(ParticleSystem ps)
        {
            var r = ps.GetComponent<ParticleSystemRenderer>();
            return r != null && r.renderMode == ParticleSystemRenderMode.None && ps.trails.enabled &&
                   Fastest(ps.main.startSpeed) < 0.01f && !ps.velocityOverLifetime.enabled &&
                   !ps.noise.enabled && !ps.forceOverLifetime.enabled;
        }

        public bool HasParticleSystems => roots.Length > 0;

        /// <summary>Some of its particles are emitted by distance (Rate over Distance).</summary>
        public readonly bool CanMove;

        /// <summary>The effect flies around a circle on the preview (it shows nothing standing still).</summary>
        public bool Moves { get; private set; }

        public void StartMoving() => Moves = CanMove;

        /// <summary>Radius of the circle it flies: wider for a big sword than for a spark.</summary>
        public float MotionRadius = LabSettings.MotionRadius;

        /// <summary>Whether a system speaks for how long the effect lasts: a trail does not when there is something else to see.</summary>
        bool Counts(ParticleSystem ps) => !trailOnly.Contains(ps) || (Moves && trailOnly.Count == all.Length);
        float time;

        /// <summary>Where a moving effect is at a time and which way it faces; a lap takes MaxLoopLength.</summary>
        void Place(float t)
        {
            if (!Moves) return;
            var angle = t / LabSettings.MaxLoopLength * Mathf.PI * 2f;
            var r = MotionRadius;
            Instance.transform.SetPositionAndRotation(
                new Vector3(Mathf.Cos(angle) * r, LabSettings.MotionHeight, Mathf.Sin(angle) * r),
                Quaternion.LookRotation(new Vector3(-Mathf.Sin(angle), 0f, Mathf.Cos(angle))));
        }

        public IReadOnlyList<ParticleSystem> Systems => all;

        /// <summary>A root system says it repeats, and something is really emitted again and again.</summary>
        public bool DeclaresLoop => roots.Any(ps => ps.main.loop) && Repeats;

        /// <summary>
        /// Some looping system emits. Many impacts have a looping root that emits nothing and only
        /// holds one-shot bursts: warmed up as a loop they would show their last smoke, not the flash.
        /// </summary>
        public bool Repeats => all.Any(ps => ps.main.loop && ps.emission.enabled && Counts(ps) &&
            (Max(ps.emission.rateOverTime) > 0f || (Moves && Max(ps.emission.rateOverDistance) > 0f) || ps.emission.burstCount > 0));

        /// <summary>Length of one cycle of the longest looping root system (seconds).</summary>
        public float CycleLength =>
            roots.Where(ps => ps.main.loop).Select(ps => ps.main.duration / Speed(ps)).DefaultIfEmpty(0f).Max();

        /// <summary>Longest time a particle can take to appear and die, used to warm up a loop.</summary>
        public float LongestLifetime =>
            all.Select(ps => (Max(ps.main.startLifetime) + Max(ps.main.startDelay)) / Speed(ps)).DefaultIfEmpty(0f).Max();

        /// <summary>A system in slow motion takes longer than its settings say.</summary>
        static float Speed(ParticleSystem ps) => Mathf.Max(0.01f, ps.main.simulationSpeed);

        public void Restart()
        {
            time = 0f;
            Place(time);
            foreach (var ps in roots)
                ps.Simulate(0f, true, true, false);
        }

        public void Step(float seconds)
        {
            time += seconds;
            Place(time);
            foreach (var ps in roots)
                ps.Simulate(seconds, true, false, false);
        }

        public int ParticleCount => all.Where(Counts).Sum(ps => ps.particleCount);

        /// <summary>
        /// Adds the world-space extent of every live particle that is drawn
        /// (its center plus and minus half its size on each axis).
        /// </summary>
        public void CollectPoints(List<Vector3> points, List<float> drawnSizes = null)
        {
            foreach (var r in renderers)
            {
                var ps = r.GetComponent<ParticleSystem>();
                if (ps == null || !r.enabled || !r.gameObject.activeInHierarchy || ps.particleCount == 0) continue;
                if (!Moves && trailOnly.Contains(ps)) continue; // nothing to see until it flies
                if (buffer.Length < ps.particleCount) buffer = new ParticleSystem.Particle[ps.particleCount * 2];
                var n = ps.GetParticles(buffer);
                var space = ps.main.simulationSpace;
                var local = space == ParticleSystemSimulationSpace.Local ? ps.transform
                    : space == ParticleSystemSimulationSpace.Custom ? ps.main.customSimulationSpace
                    : null;
                var scale = SizeScale(ps);
                var reach = Reach(r);
                var drawn = DrawnSize(r);
                // A bullet may be nothing but its trail: thin, so it counts as wide as it is worth showing.
                var trails = ps.trails;
                var trail = trails.enabled ? Max(trails.widthOverTrail) * TrailWidths : 0f;
                for (var i = 0; i < n; i++)
                {
                    // A ring buffer keeps the ones that are over (faded out), and they still fly away.
                    var left = buffer[i].remainingLifetime / Mathf.Max(0.001f, buffer[i].startLifetime);
                    if (left <= 0f || (left < 0.02f && buffer[i].GetCurrentColor(ps).a == 0)) continue;
                    var p = local != null ? local.TransformPoint(buffer[i].position) : buffer[i].position;
                    var h = Vector3.Scale(buffer[i].GetCurrentSize3D(ps), scale) * reach;
                    var radius = Mathf.Max(h.x, h.y, h.z);
                    points.Add(p + new Vector3(radius, radius, radius));
                    points.Add(p - new Vector3(radius, radius, radius));
                    drawnSizes?.Add(Mathf.Max(radius / reach * drawn, trails.sizeAffectsWidth ? trail * radius / reach : trail));
                }
            }
        }

        /// <summary>How much the transform's scale enlarges a particle, by the system's Scaling Mode.</summary>
        static Vector3 SizeScale(ParticleSystem ps)
        {
            var s = ps.main.scalingMode switch
            {
                ParticleSystemScalingMode.Hierarchy => ps.transform.lossyScale,
                ParticleSystemScalingMode.Local => ps.transform.localScale,
                _ => Vector3.one,
            };
            return new Vector3(Mathf.Abs(s.x), Mathf.Abs(s.y), Mathf.Abs(s.z));
        }

        /// <summary>
        /// How far a particle of size 1 reaches from its center: half for a billboard; a mesh
        /// particle is as big as its mesh, which may be modelled in centimeters or in meters.
        /// </summary>
        /// <summary>Frame mesh particles as if their mesh were one unit big (the second try of the recorder).</summary>
        public static bool PlainMeshSize;

        public bool HasMeshParticles => renderers.Any(r => r.renderMode == ParticleSystemRenderMode.Mesh);

        static float Reach(ParticleSystemRenderer r)
        {
            if (r.renderMode != ParticleSystemRenderMode.Mesh || PlainMeshSize) return 0.5f;
            var meshes = new Mesh[Mathf.Max(1, r.meshCount)];
            r.GetMeshes(meshes);
            var reach = 0f;
            foreach (var mesh in meshes)
            {
                if (mesh == null) continue;
                var c = mesh.bounds.center;
                var e = mesh.bounds.extents;
                reach = Mathf.Max(reach, Mathf.Abs(c.x) + e.x, Mathf.Abs(c.y) + e.y, Mathf.Abs(c.z) + e.z);
            }
            return reach > 0f ? reach : 0.5f;
        }

        // How many widths of a trail are framed as if they were one particle.
        const float TrailWidths = 20f;

        /// <summary>How big a particle of size 1 looks: a mesh may be modelled small and far from its pivot.</summary>
        static float DrawnSize(ParticleSystemRenderer r)
        {
            if (r.renderMode != ParticleSystemRenderMode.Mesh || r.mesh == null || PlainMeshSize) return 1f;
            var size = r.mesh.bounds.size;
            return Mathf.Max(size.x, size.y, size.z);
        }

        /// <summary>Another throw of the dice: a one-sided coin may spin with its back to the camera all the time.</summary>
        public static bool OtherSeed;

        /// <summary>
        /// Lets particles be bigger on the screen than their Max Particle Size, which keeps them from
        /// covering a game's screen and makes a single quad a dot here. False when nothing was limited.
        /// </summary>
        public bool AllowScreenSize(float share)
        {
            var limited = renderers.Where(r => r.enabled && r.renderMode != ParticleSystemRenderMode.Mesh && r.maxParticleSize < share).ToList();
            limited.ForEach(r => r.maxParticleSize = share);
            return limited.Count > 0;
        }

        /// <summary>Raises the effect: rain and snow hang above the camera in a game, not at the ground.</summary>
        public void Lift(float height) => Instance.transform.position = Vector3.up * height;

        public IEnumerable<Material> Materials =>
            Instance.GetComponentsInChildren<Renderer>(true)
                .SelectMany(r => r is ParticleSystemRenderer p
                    ? r.sharedMaterials.Append(p.trailMaterial)
                    : r.sharedMaterials)
                .Where(m => m != null)
                .Distinct();

        public void Destroy() => Object.DestroyImmediate(Instance);

        /// <summary>The largest value a curve or constant can take.</summary>
        static float Max(ParticleSystem.MinMaxCurve c) => c.mode switch
        {
            ParticleSystemCurveMode.Constant => c.constant,
            ParticleSystemCurveMode.TwoConstants => Mathf.Max(c.constantMin, c.constantMax),
            ParticleSystemCurveMode.Curve => c.curveMultiplier * MaxKey(c.curve),
            ParticleSystemCurveMode.TwoCurves => c.curveMultiplier * Mathf.Max(MaxKey(c.curveMin), MaxKey(c.curveMax)),
            _ => 0f,
        };

        /// <summary>The highest speed whichever way it goes: an effect that sucks particles in has a negative one.</summary>
        static float Fastest(ParticleSystem.MinMaxCurve c)
        {
            float Reach(AnimationCurve k) => k == null || k.length == 0 ? 1f : k.keys.Max(x => Mathf.Abs(x.value));
            return c.mode switch
            {
                ParticleSystemCurveMode.Constant => Mathf.Abs(c.constant),
                ParticleSystemCurveMode.TwoConstants => Mathf.Max(Mathf.Abs(c.constantMin), Mathf.Abs(c.constantMax)),
                ParticleSystemCurveMode.Curve => Mathf.Abs(c.curveMultiplier) * Reach(c.curve),
                _ => Mathf.Abs(c.curveMultiplier) * Mathf.Max(Reach(c.curveMin), Reach(c.curveMax)),
            };
        }

        static float MaxKey(AnimationCurve curve) =>
            curve == null || curve.length == 0 ? 1f : curve.keys.Max(k => k.value);
    }
}
