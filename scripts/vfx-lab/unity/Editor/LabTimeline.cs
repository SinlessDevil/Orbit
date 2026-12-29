using System.Collections.Generic;
using System.Linq;
using UnityEngine;

namespace Lab
{
    /// <summary>
    /// What to record, found by simulating the effect once: where the clip starts
    /// (a loop is warmed up first, empty leading frames are skipped), how many
    /// frames it has and the space its particles cover.
    /// </summary>
    public sealed class LabTimeline
    {
        public bool Loop;
        public int WarmUpFrames;  // frames simulated before frame 0 of the clip
        public int Frames;
        public Bounds Bounds;
        public bool Empty;
        bool fallsThrough;        // part of it falls through the ground, which hides it
        public Bounds? Follow;    // a flying effect: what to keep in the frame, relative to the effect
        public Bounds? CloseUp;   // specks in a wide volume: the part worth showing when the whole shows nothing
        public bool FewBig;       // one to three particles as big as the effect itself
        public bool Chase;        // the close-up follows the particle (Bounds are relative to it)

        public float Duration => Frames / (float)LabSettings.Fps;

        static float Dt => 1f / LabSettings.Fps;
        static int ToFrames(float seconds) => Mathf.CeilToInt(seconds * LabSettings.Fps);

        // Particle extents are sampled every few frames: enough for framing, cheap for big effects.
        const int PointStride = 2;
        // Particles touching the ground reach a little below it with their size.
        const float GroundSlack = 0.5f;

        /// <param name="fly">Make an effect that also emits by distance fly, though it shows something standing.</param>
        public static LabTimeline Analyse(LabEffect effect, bool fly = false)
        {
            if (fly && effect.CanMove && !effect.HasFlightTrail)
            {
                effect.StartMoving();
                return AnalyseLoop(effect, ToFrames(LabSettings.MaxLoopLength));
            }
            var timeline = Standing(effect);
            if (effect.HasFlightTrail)
            {
                // An arrow or a projectile: it flies so that its trail shows, once if it lives once.
                // The camera flies along, close enough to see the arrow, with room for its trail.
                var size = Mathf.Max(LabSettings.TrailView, timeline.Empty ? 0f : timeline.Bounds.extents.magnitude * 0.65f);
                effect.MotionRadius = Mathf.Max(LabSettings.MotionRadius, size * 1.5f);
                effect.StartMoving();
                timeline = effect.Repeats ? AnalyseLoop(effect, ToFrames(LabSettings.MaxLoopLength)) : AnalyseOnce(effect);
                timeline.Follow = new Bounds(Vector3.zero, Vector3.one * size);
                return timeline;
            }
            if (!timeline.Empty || !effect.CanMove) return timeline;
            // A trail that emits only while moving shows nothing standing still: fly it
            // around a circle for exactly one lap, so the clip loops without a jump.
            effect.StartMoving();
            return AnalyseLoop(effect, ToFrames(LabSettings.MaxLoopLength));
        }

        /// <summary>
        /// How high to hang an effect that falls (snow, rain): as deep as its particles go below its
        /// origin, but not much higher than it is wide. The stage's ground must not be solid.
        /// </summary>
        public static float FallHeight(LabEffect effect)
        {
            var frames = ToFrames(Mathf.Min(effect.LongestLifetime + 0.2f, LabSettings.MaxLength * 1.5f));
            effect.Restart();
            var points = Simulate(effect, frames, out _, out _, null);
            if (points.Count == 0) return 0f;
            var bounds = TrimmedBounds(points);
            return Mathf.Min(-bounds.min.y, Mathf.Max(2f, 0.8f * Mathf.Max(bounds.size.x, bounds.size.z)));
        }

        static LabTimeline Standing(LabEffect effect)
        {
            if (effect.DeclaresLoop)
            {
                var loop = AnalyseLoop(effect, 0);
                if (!loop.Empty) return loop;
                // Declared as a loop but nothing is alive after the warm-up: a one-shot.
            }
            return AnalyseOnce(effect);
        }

        /// <summary>One cycle once the loop is in its steady state.</summary>
        static LabTimeline AnalyseLoop(LabEffect effect, int forcedFrames)
        {
            var warmUp = ToFrames(Mathf.Min(effect.LongestLifetime, LabSettings.MaxLength));
            // A clip shorter than the cycle starts where a cycle starts: a burst every 5 seconds
            // would otherwise fall into the part that is not recorded.
            var cycle = effect.CycleLength;
            if (forcedFrames == 0 && cycle > LabSettings.MaxLoopLength && cycle <= LabSettings.MaxLength * 2f)
                warmUp = ToFrames(Mathf.Ceil(warmUp / (float)LabSettings.Fps / cycle) * cycle);
            var frames = forcedFrames > 0 ? forcedFrames : Mathf.Clamp(ToFrames(effect.CycleLength),
                ToFrames(LabSettings.MinLength), ToFrames(LabSettings.MaxLoopLength));
            effect.Restart();
            for (var i = 0; i < warmUp; i++) effect.Step(Dt);
            var sizes = new List<float>();
            var points = Simulate(effect, frames, out var counts, out _, sizes);
            var timeline = Finish(new LabTimeline { Loop = true, WarmUpFrames = warmUp, Frames = frames }, points);
            timeline.FindCloseUp(points, sizes, counts);
            return timeline;
        }

        /// <summary>From the first visible particle to a moment after the last one dies.</summary>
        static LabTimeline AnalyseOnce(LabEffect effect)
        {
            var maxFrames = ToFrames(LabSettings.MaxLength);
            effect.Restart();
            var sizes = new List<float>();
            var points = Simulate(effect, maxFrames, out var counts, out var aboveGround, sizes);
            var timeline = Finish(new LabTimeline { Frames = maxFrames }, points);
            // What fell through the ground is out of sight: the clip ends when nothing is left above it.
            var alive = timeline.fallsThrough ? aboveGround : counts;
            var firstAlive = System.Array.FindIndex(alive, c => c > 0);
            var lastAlive = System.Array.FindLastIndex(alive, c => c > 0);
            if (lastAlive == maxFrames - 1)
            {
                // Still alive at the limit: a repeating effect never ends by itself, show it as a
                // loop; a one-shot (a decal that stays for long) is shown from its start.
                timeline.Loop = effect.Repeats;
                timeline.Frames = ToFrames(LabSettings.MaxLoopLength);
            }
            else if (firstAlive >= 0)
            {
                var first = Mathf.Max(0, firstAlive - 1);
                var end = lastAlive + ToFrames(LabSettings.TailAfterLastParticle);
                timeline.WarmUpFrames = first;
                timeline.Frames = Mathf.Clamp(end + 1 - first, ToFrames(LabSettings.MinLength), maxFrames - first);
            }
            timeline.FindCloseUp(points, sizes, counts);
            return timeline;
        }

        /// <summary>Steps through the frames: particles alive, extents seen above the ground, all extents.</summary>
        static List<Vector3> Simulate(LabEffect effect, int frames, out int[] counts, out int[] aboveGround,
            List<float> drawnSizes)
        {
            counts = new int[frames];
            aboveGround = new int[frames];
            var points = new List<Vector3>();
            for (var frame = 0; frame < frames; frame++)
            {
                if (frame > 0) effect.Step(Dt);
                counts[frame] = effect.ParticleCount;
                if (frame % PointStride != 0)
                {
                    aboveGround[frame] = aboveGround[frame - 1];
                    continue;
                }
                var from = points.Count;
                effect.CollectPoints(points, drawnSizes);
                for (var i = from; i < points.Count; i++)
                    if (points[i].y >= LabStage.GroundY - GroundSlack) aboveGround[frame]++;
            }
            return points;
        }

        static LabTimeline Finish(LabTimeline timeline, List<Vector3> points)
        {
            timeline.Empty = points.Count == 0;
            if (timeline.Empty)
            {
                timeline.Bounds = new Bounds(Vector3.zero, Vector3.one);
                return timeline;
            }
            var bounds = TrimmedBounds(points);
            // Falls through the ground (debris without collision): it reaches far deeper
            // below the ground than above it. In a game the ground hides that part, so it
            // does not widen the frame. A burst centered on its origin reaches both ways alike.
            var depth = LabStage.GroundY - bounds.min.y;
            var height = Mathf.Max(bounds.max.y - LabStage.GroundY, GroundSlack);
            if (depth > GroundSlack && depth > 3f * height)
            {
                var above = points.Where(p => p.y >= LabStage.GroundY - GroundSlack).ToList();
                if (above.Count > 0) bounds = TrimmedBounds(above);
                timeline.fallsThrough = true;
            }
            timeline.Bounds = bounds;
            return timeline;
        }

        /// <summary>
        /// The view for specks scattered over a wide volume (snow over 20 meters): around the middle
        /// particle, as close as a typical particle needs to be seen, but with several of them in it.
        /// </summary>
        void FindCloseUp(List<Vector3> points, List<float> drawnSizes, int[] counts)
        {
            if (points.Count == 0) return;
            var centers = new List<Vector3>(points.Count / 2);
            var sizes = new List<float>(points.Count / 2);
            for (var i = 0; i + 1 < points.Count; i += 2)
            {
                var size = drawnSizes[i / 2];
                var center = (points[i] + points[i + 1]) * 0.5f;
                if (size <= 0f || (fallsThrough && center.y < LabStage.GroundY)) continue;
                centers.Add(center);
                sizes.Add(size);
            }
            if (sizes.Count == 0) return;
            var typical = sizes.OrderBy(v => v).ElementAt(sizes.Count / 2);
            var whole = Mathf.Max(Bounds.size.x, Bounds.size.y, Bounds.size.z);
            var busy = counts.Where(c => c > 0).ToArray();
            FewBig = busy.Length > 0 && busy.Max() <= 3 && typical > whole * 0.3f;
            if (busy.Length > 0 && busy.Max() <= 2 && whole > typical * LabSettings.CloseUpSizes)
            {
                Chase = true;
                CloseUp = new Bounds(Vector3.zero, Vector3.one * (typical * LabSettings.ChaseSizes));
                return;
            }
            float Middle(System.Func<Vector3, float> axis) => centers.Select(axis).OrderBy(v => v).ElementAt(centers.Count / 2);
            var middle = new Vector3(Middle(p => p.x), Middle(p => p.y), Middle(p => p.z));
            var near = centers.OrderBy(p => (p - middle).sqrMagnitude).First();
            var frames = Mathf.Max(1, (counts.Count(c => c > 0) + PointStride - 1) / PointStride);
            // A swarm of five flies cannot have many in the frame: a fifth of them is enough then.
            var wanted = Mathf.Min(LabSettings.CloseUpParticles, 0.2f * centers.Count / frames) * frames;
            for (var edge = Mathf.Min(typical * LabSettings.CloseUpSizes, whole * 0.5f); edge < whole * 0.7f; edge *= 1.3f)
            {
                var box = new Bounds(near, Vector3.one * edge);
                if (centers.Count(box.Contains) < wanted) continue;
                CloseUp = box;
                return;
            }
        }

        /// <summary>
        /// The box around the particles without the rarest strays: a few sparks
        /// flying far away should not shrink the effect to a dot in the frame.
        /// </summary>
        static Bounds TrimmedBounds(List<Vector3> points)
        {
            float Low(float[] v) => v[Mathf.FloorToInt((v.Length - 1) * LabSettings.FramingTrim)];
            float High(float[] v) => v[Mathf.CeilToInt((v.Length - 1) * (1f - LabSettings.FramingTrim))];
            var xs = points.Select(p => p.x).OrderBy(v => v).ToArray();
            var ys = points.Select(p => p.y).OrderBy(v => v).ToArray();
            var zs = points.Select(p => p.z).OrderBy(v => v).ToArray();
            var min = new Vector3(Low(xs), Low(ys), Low(zs));
            var max = new Vector3(High(xs), High(ys), High(zs));
            var bounds = new Bounds();
            bounds.SetMinMax(min, max);
            return bounds;
        }

        /// <summary>Puts the effect at frame 0 of the clip.</summary>
        public void Rewind(LabEffect effect)
        {
            effect.Restart();
            for (var i = 0; i < WarmUpFrames; i++) effect.Step(Dt);
        }
    }
}
