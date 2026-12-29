using UnityEngine;
using UnityEngine.Rendering;

namespace Lab
{
    /// <summary>
    /// A floor grid under the effect for a sense of depth: an opaque quad whose
    /// texture holds thin lines that fade into the background color at the
    /// edges, so the floor has no visible border. The texture is built once
    /// per editor session and shared by every recording.
    /// </summary>
    public static class LabFloorGrid
    {
        const int TextureSize = 2048;
        // One per stage: [0] dark, [1] light.
        static readonly Texture2D[] textures = new Texture2D[2];
        static readonly Material[] urpMaterials = new Material[2], builtinMaterials = new Material[2];
        static int Stage => LabSettings.LightStage ? 1 : 0;

        public static GameObject Create(Bounds effectBounds, int layer)
        {
            var size = effectBounds.size;
            var cell = NiceStep(Mathf.Max(size.x, size.y, size.z) / 4f);
            var side = cell * LabSettings.GridCells;

            var floor = GameObject.CreatePrimitive(PrimitiveType.Quad);
            floor.name = "Lab Floor";
            floor.layer = layer;
            Object.DestroyImmediate(floor.GetComponent<Collider>());

            // On the ground (y = 0) when the effect stands on it; under the effect
            // when it reaches well below the ground (an explosion centered on its origin).
            var y = effectBounds.min.y < LabStage.GroundY - effectBounds.size.y * 0.25f
                ? effectBounds.min.y
                : Mathf.Min(LabStage.GroundY, effectBounds.min.y);
            // Centered under the effect and snapped to the grid so lines cross the origin.
            var center = effectBounds.center;
            var x = Mathf.Round(center.x / cell) * cell;
            var z = Mathf.Round(center.z / cell) * cell;
            floor.transform.SetPositionAndRotation(
                new Vector3(x, y - cell * 0.02f, z), Quaternion.Euler(90f, 0f, 0f));
            floor.transform.localScale = new Vector3(side, side, 1f);
            floor.GetComponent<MeshRenderer>().sharedMaterial = FloorMaterial();
            return floor;
        }

        /// <summary>The unlit floor material of the pipeline that renders now.</summary>
        static Material FloorMaterial()
        {
            var urp = GraphicsSettings.currentRenderPipeline != null;
            ref var material = ref (urp ? urpMaterials : builtinMaterials)[Stage];
            if (material != null) return material;
            material = new Material(Shader.Find(urp ? "Universal Render Pipeline/Unlit" : "Unlit/Texture"))
                { hideFlags = HideFlags.HideAndDontSave };
            material.mainTexture = GridTexture();
            if (material.HasProperty("_BaseMap")) material.SetTexture("_BaseMap", GridTexture());
            if (material.HasProperty("_BaseColor")) material.SetColor("_BaseColor", Color.white);
            material.renderQueue = 1; // before everything: ripples under water have a queue of 100
            return material;
        }

        /// <summary>1, 2 or 5 times a power of ten, close to the wanted cell size.</summary>
        static float NiceStep(float wanted)
        {
            if (wanted <= 0f) return 1f;
            var power = Mathf.Pow(10f, Mathf.Floor(Mathf.Log10(wanted)));
            var n = wanted / power;
            return (n < 1.5f ? 1f : n < 3.5f ? 2f : n < 7.5f ? 5f : 10f) * power;
        }

        static Texture2D GridTexture()
        {
            ref var texture = ref textures[Stage];
            if (texture != null) return texture;
            texture = new Texture2D(TextureSize, TextureSize, TextureFormat.RGBA32, true, false)
            {
                hideFlags = HideFlags.HideAndDontSave,
                wrapMode = TextureWrapMode.Clamp,
                filterMode = FilterMode.Trilinear,
                anisoLevel = 16,
            };
            var pixels = new Color32[TextureSize * TextureSize];
            var cellPx = TextureSize / (float)LabSettings.GridCells;
            var half = TextureSize * 0.5f;
            Color bg = LabSettings.Background, minor = LabSettings.GridMinor, major = LabSettings.GridMajor;
            for (var py = 0; py < TextureSize; py++)
            {
                var lineY = Line(py, cellPx, out var majorY);
                var dy = (py - half) / half;
                for (var px = 0; px < TextureSize; px++)
                {
                    var lineX = Line(px, cellPx, out var majorX);
                    var useX = lineX >= lineY;
                    var line = useX ? lineX : lineY;
                    var isMajor = useX ? majorX : majorY;
                    var dx = (px - half) / half;
                    var fade = 1f - Mathf.SmoothStep(0.25f, 0.95f, Mathf.Sqrt(dx * dx + dy * dy));
                    pixels[py * TextureSize + px] = Color.Lerp(bg, isMajor ? major : minor, line * fade);
                }
            }
            texture.SetPixels32(pixels);
            texture.Apply(true, true);
            return texture;
        }

        /// <summary>Coverage 0..1 of a grid line at this coordinate, slightly soft.</summary>
        static float Line(int p, float cellPx, out bool major)
        {
            var index = Mathf.RoundToInt(p / cellPx);
            var distance = Mathf.Abs(p - index * cellPx);
            major = index % LabSettings.GridMajorEvery == 0;
            return Mathf.Clamp01((major ? 2.2f : 1.4f) - distance);
        }
    }
}
