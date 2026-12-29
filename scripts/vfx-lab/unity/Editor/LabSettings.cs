using UnityEngine;

namespace Lab
{
    /// <summary>
    /// The look of every preview in one place: size, speed, camera angle,
    /// background and floor grid colors. Change these to restyle a whole pack.
    /// </summary>
    public static class LabSettings
    {
        // Output size of the preview and the poster (pixels). Frames are
        // rendered at Supersample times this size and scaled down for clean edges.
        public const int Width = 512;
        public const int Height = 384;
        public const int Supersample = 2;
        // 25 fps: a GIF stores frame delays in 1/100 s, so 25 fps (4/100) plays
        // at its true speed while 30 fps would be rounded.
        public const int Fps = 25;

        // How long a preview may be (seconds). A non-looping effect plays once and
        // stops when its last particle dies; a looping one records one cycle.
        public const float MinLength = 1.0f;
        public const float MaxLength = 6.0f;
        // A loop shows one cycle, at most this long (keeps GIFs of endless effects small).
        public const float MaxLoopLength = 4.0f;
        public const float TailAfterLastParticle = 0.15f;

        // Trails that emit only while moving fly around a circle (one lap = MaxLoopLength).
        public const float MotionRadius = 2f;
        public const float MotionHeight = 1f;
        // Least width of the view that flies along with such an effect (world units).
        public const float TrailView = 1.6f;

        // Perspective camera: field of view, look-down angle and side angle (degrees).
        public const float FieldOfView = 32f;
        public const float Pitch = 26f;
        public const float Yaw = -32f;
        // Share of the frame the effect may fill (1 = touches the edges).
        public const float Fill = 0.82f;
        // Share of particle extents ignored at each side when framing (strays).
        public const float FramingTrim = 0.01f;
        // The close-up of an effect whose particles are specks in a wide volume (snow, rain):
        // how many particles fit across the frame, and how many should be in it on average.
        public const float CloseUpSizes = 18f;
        public const int CloseUpParticles = 2;
        // The most a particle may take of the screen there (packs limit snow to 1.5% of it).
        public const float CloseUpSpeck = 0.03f;
        // A preview whose best frame shows the effect on less than this share of the picture is shot in other ways.
        public const float FaintShare = 0.006f;
        // One or two particles that fly far away (a bullet) are followed; sizes across the frame then.
        public const float ChaseSizes = 4f;

        // Background and floor grid (sRGB bytes; the floor fades into the background).
        // Black smoke or a Multiply shader cannot be seen on it: such a clip is shot on the light stage.
        public static bool LightStage;
        public static Color32 Background => LightStage ? new Color32(198, 204, 214, 255) : new Color32(18, 20, 25, 255);
        public static Color32 GridMinor => LightStage ? new Color32(178, 185, 198, 255) : new Color32(48, 54, 66, 255);
        public static Color32 GridMajor => LightStage ? new Color32(152, 161, 178, 255) : new Color32(70, 79, 96, 255);
        public const int GridCells = 24;
        public const int GridMajorEvery = 4;

        // Every lab object lives on this layer so nothing else in an open scene shows up.
        public const int Layer = 31;

        public const int RandomSeed = 20261210;
        public const int OtherSeed = 2;
    }
}
