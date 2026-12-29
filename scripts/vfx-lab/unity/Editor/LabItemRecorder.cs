using System;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEngine;

namespace Lab
{
    /// <summary>What one recorded prefab turned out to be.</summary>
    public sealed class LabRecording
    {
        public string Prefab;
        public bool Loop;
        public float Duration;
        public Bounds Bounds;
        public LabPipelineProbe.Result Pipeline;
        public LabTraits Traits;
        public bool MovesOnPreview; // a trail flown in a circle so it emits
        public LabItemRecorder.View View; // the way it was shot that showed the most
        public bool Chased;         // the camera followed one fast particle
        public float Share;         // how much of the best frame the effect covers
    }

    /// <summary>A prefab that is not an effect to record (no particles, nothing visible).</summary>
    public sealed class LabSkipException : Exception
    {
        public LabSkipException(string message) : base(message) { }
    }

    /// <summary>
    /// Records one prefab: builds the stage, simulates the effect once to find
    /// its length and size, frames the camera, streams every frame into a GIF and
    /// saves the brightest frame as the poster.
    /// </summary>
    public static class LabItemRecorder
    {
        /// <summary>How a clip is shot: the usual view first, the others only when it shows next to nothing.</summary>
        [Flags]
        public enum View
        {
            Usual = 0,
            PlainMesh = 1, // mesh particles framed by the other guess of their size
            Lift = 2,      // hung above the ground: snow and rain fall from their origin
            Fly = 4,       // flown around a circle: it emits by distance
            CloseUp = 8,   // a part of a wide effect with tiny particles
            Light = 16,    // black smoke on the light stage
            Seed = 32,     // with another random seed
            ScreenSize = 64, // without the limit of a particle's size on the screen, for one big quad
        }

        // Close-up twice: black flies show nothing in it until the stage is light.
        static readonly View[] otherViews =
            { View.PlainMesh, View.Seed, View.Lift, View.Fly, View.ScreenSize, View.CloseUp, View.Lift | View.CloseUp, View.Light, View.CloseUp };

        /// <summary>
        /// Records the prefab. When next to nothing is visible, the other ways to shoot it are tried
        /// one after another; each that makes it clearly more visible is kept and the next adds to it.
        /// </summary>
        public static LabRecording Record(string prefabPath, string gifPath, string posterPath)
        {
            var kept = Shoot(prefabPath, gifPath, posterPath, View.Usual);
            if (kept.Share >= LabSettings.FaintShare) return kept;
            string gif2 = gifPath + ".2.gif", poster2 = posterPath + ".2.png";
            var tried = $"usual {kept.Share:P2}";
            foreach (var view in otherViews)
            {
                if (kept.View.HasFlag(view)) continue; // petals need two at once: lifted they are still specks
                var other = Shoot(prefabPath, gif2, poster2, kept.View | view);
                if (other == null) continue;
                tried += $", {other.View} {other.Share:P2}";
                if (other.Share > kept.Share * 1.4f)
                {
                    File.Copy(gif2, gifPath, true);
                    File.Copy(poster2, posterPath, true);
                    kept = other;
                }
                File.Delete(gif2);
                File.Delete(poster2);
                if (kept.Share >= LabSettings.FaintShare) break;
            }
            Debug.Log($"[Lab] faint: {prefabPath}: {kept.View} ({tried})");
            return kept;
        }

        /// <summary>One clip in the given view, or null when that view changes nothing for this effect.</summary>
        static LabRecording Shoot(string prefabPath, string gifPath, string posterPath, View view)
        {
            LabEffect.PlainMeshSize = view.HasFlag(View.PlainMesh);
            LabEffect.OtherSeed = view.HasFlag(View.Seed);
            LabSettings.LightStage = view.HasFlag(View.Light);
            try
            {
                return ShootStage(prefabPath, gifPath, posterPath, view);
            }
            finally
            {
                LabEffect.PlainMeshSize = LabEffect.OtherSeed = LabSettings.LightStage = false;
            }
        }

        static LabRecording ShootStage(string prefabPath, string gifPath, string posterPath, View view)
        {
            var prefab = AssetDatabase.LoadAssetAtPath<GameObject>(prefabPath)
                ?? throw new LabSkipException("not a prefab");
            if (prefab.GetComponentInChildren<ParticleSystem>(true) == null)
                throw new LabSkipException("no particle systems");

            var traits = LabTraits.Of(prefab);
            using var stage = new LabStage();
            var effect = new LabEffect(prefab, LabSettings.Layer);
            stage.Adopt(effect.Instance);
            var pipeline = LabPipelineProbe.Probe(effect.Materials);
            // LAB_FORCE_BUILTIN=1 renders with the built-in pipeline whatever the probe says (to check the probe).
            LabPipelineSwitch.Use(pipeline.RenderBuiltin || Environment.GetEnvironmentVariable("LAB_FORCE_BUILTIN") == "1");

            if (view.HasFlag(View.PlainMesh) && !effect.HasMeshParticles) return null;
            if (view.HasFlag(View.Fly) && (!effect.CanMove || effect.HasFlightTrail)) return null;
            if (view.HasFlag(View.Lift))
            {
                stage.SolidGround = false;
                var height = LabTimeline.FallHeight(effect);
                stage.SolidGround = true;
                if (height < 0.3f) return null;
                effect.Lift(height);
            }
            var timeline = LabTimeline.Analyse(effect, view.HasFlag(View.Fly));
            if (timeline.Empty && view != View.Usual) return null;
            if (timeline.Empty) throw new LabSkipException("no visible particles");
            var closeUp = view.HasFlag(View.CloseUp);
            if (closeUp && timeline.CloseUp == null) return null;
            if (closeUp) effect.AllowScreenSize(LabSettings.CloseUpSpeck);
            if (view.HasFlag(View.ScreenSize) && (!timeline.FewBig || !effect.AllowScreenSize(1f))) return null;
            var chase = closeUp && timeline.Chase;
            var framed = closeUp ? timeline.CloseUp.Value : timeline.Follow ?? timeline.Bounds;
            var floor = LabFloorGrid.Create(closeUp ? framed : timeline.Bounds, LabSettings.Layer);
            stage.Adopt(floor);
            var floorHome = floor.transform.position;
            LabFraming.Frame(stage.Camera, framed);
            var eye = stage.Camera.transform.position;
            var anchor = Vector3.zero;
            void FlyAlong()
            {
                if (chase)
                {
                    if (effect.TryAnchor(out var now)) anchor = now;
                    stage.Camera.transform.position = eye + anchor;
                    // The floor goes along by whole grid steps, so its lines run past as if it were endless.
                    var step = floor.transform.localScale.x / LabSettings.GridCells * LabSettings.GridMajorEvery;
                    floor.transform.position = floorHome +
                        new Vector3(Mathf.Round(anchor.x / step) * step, anchor.y, Mathf.Round(anchor.z / step) * step);
                }
                else if (!closeUp && timeline.Follow != null)
                    stage.Camera.transform.position = eye + effect.Instance.transform.position;
            }

            Directory.CreateDirectory(Path.GetDirectoryName(gifPath)!);
            Directory.CreateDirectory(Path.GetDirectoryName(posterPath)!);
            float share;
            using (var grabber = new LabFrameGrabber(stage.Camera))
            {
                var renderers = effect.Instance.GetComponentsInChildren<Renderer>(true).Where(r => r.enabled).ToList();
                void CaptureEmptyStage()
                {
                    renderers.ForEach(r => r.enabled = false);
                    grabber.CaptureEmptyStage();
                    renderers.ForEach(r => r.enabled = true);
                }
                CaptureEmptyStage();
                // A moving camera sees another floor every frame: compare with that one.
                var moving = chase || !closeUp && timeline.Follow != null;

                using (var gif = new LabEncoder.GifStream(grabber.Width, grabber.Height, gifPath))
                {
                    timeline.Rewind(effect);
                    FlyAlong();
                    for (var i = 0; i < timeline.Frames; i++)
                    {
                        if (i > 0) effect.Step(1f / LabSettings.Fps);
                        FlyAlong();
                        if (moving) CaptureEmptyStage();
                        gif.Write(grabber.Grab());
                    }
                    gif.Finish();
                }
                var full = posterPath + ".full.png";
                grabber.SaveBest(full);
                LabEncoder.Poster(full, posterPath);
                File.Delete(full);
                share = grabber.BestShare;
            }

            return new LabRecording
            {
                Prefab = prefabPath,
                Loop = timeline.Loop,
                Duration = (float)Math.Round(timeline.Duration, 2),
                Bounds = timeline.Bounds,
                Pipeline = pipeline,
                Traits = traits,
                MovesOnPreview = effect.Moves,
                View = view,
                Share = share,
                Chased = chase,
            };
        }
    }
}
