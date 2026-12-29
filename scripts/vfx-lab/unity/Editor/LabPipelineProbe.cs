using System.Collections.Generic;
using System.Linq;
using UnityEngine;
using UnityEngine.Rendering;

namespace Lab
{
    /// <summary>
    /// Which render pipelines draw an effect's materials, read from their shaders
    /// the way Unity picks them: the first SubShader whose RenderPipeline tag fits
    /// the pipeline, then whether one of its passes has a LightMode that pipeline
    /// renders. A built-in shader without such a pass is pink in URP, a URP shader
    /// is invisible in the built-in pipeline.
    /// </summary>
    public static class LabPipelineProbe
    {
        public sealed class Result
        {
            public bool Urp;          // every material draws in URP
            public bool Builtin;      // every material draws in the built-in pipeline
            public bool Hdrp;
            public List<string> Shaders = new();
            public List<string> Missing = new(); // materials whose shader is gone

            /// <summary>The manifest's pipeline field.</summary>
            public string Label =>
                Hdrp ? "HDRP" : Urp && Builtin ? "Built-in + URP" : Urp ? "URP" : Builtin ? "Built-in" : "Built-in (частично)";

            /// <summary>Record with the built-in pipeline only when URP would show it wrong.</summary>
            public bool RenderBuiltin => !Urp && Builtin;
        }

        static readonly ShaderTagId RenderPipelineTag = new("RenderPipeline");
        static readonly ShaderTagId LightModeTag = new("LightMode");
        static readonly HashSet<string> UrpModes = new(System.StringComparer.OrdinalIgnoreCase) { "", "SRPDefaultUnlit", "UniversalForward", "UniversalForwardOnly" };
        static readonly HashSet<string> BuiltinModes = new(System.StringComparer.OrdinalIgnoreCase) { "", "Always", "ForwardBase", "Vertex", "VertexLM", "VertexLMRGBM" };

        public static Result Probe(IEnumerable<Material> materials)
        {
            var result = new Result { Urp = true, Builtin = true };
            foreach (var material in materials)
            {
                var shader = material.shader;
                if (shader == null || shader.name == "Hidden/InternalErrorShader")
                {
                    result.Missing.Add(material.name);
                    result.Urp = result.Builtin = false;
                    continue;
                }
                if (!result.Shaders.Contains(shader.name)) result.Shaders.Add(shader.name);
                if (shader.name.StartsWith("HDRP/")) result.Hdrp = true;
                result.Urp &= Draws(shader, "UniversalPipeline", UrpModes, true);
                result.Builtin &= Draws(shader, "", BuiltinModes, false);
            }
            result.Shaders.Sort();
            return result;
        }

        /// <summary>SubShaders with their RenderPipeline tag and pass LightModes, for checking the probe.</summary>
        public static string Describe(Shader shader)
        {
            var parts = new List<string>();
            for (var s = 0; s < shader.subshaderCount; s++)
            {
                var passes = Enumerable.Range(0, shader.GetPassCountInSubshader(s))
                    .Select(p => shader.FindPassTagValue(s, p, LightModeTag).name);
                parts.Add($"sub{s}[{shader.FindSubshaderTagValue(s, RenderPipelineTag).name}]: {string.Join(",", passes)}");
            }
            return $"{shader.name} ({shader.subshaderCount} subshaders, {shader.passCount} passes) {string.Join("; ", parts)}";
        }

        /// <summary>
        /// Whether a SubShader that fits the pipeline has a pass it renders. URP takes
        /// the first fitting SubShader (a built-in Standard material is pink there);
        /// the built-in pipeline skips SubShaders made only of SRP passes, as the
        /// Cartoon FX Remaster ubershader relies on (checked by rendering in the lab).
        /// </summary>
        static bool Draws(Shader shader, string pipelineTag, HashSet<string> modes, bool firstOnly)
        {
            if (pipelineTag.Length > 0 && GrabsScreenOnlyInBuiltin(shader)) return false;
            for (var s = 0; s < shader.subshaderCount; s++)
            {
                var tag = shader.FindSubshaderTagValue(s, RenderPipelineTag).name ?? "";
                if (tag.Length > 0 && tag != pipelineTag) continue;
                if (DrawsError(shader, s)) continue;
                for (var p = 0; p < shader.GetPassCountInSubshader(s); p++)
                    if (modes.Contains(shader.FindPassTagValue(s, p, LightModeTag).name ?? ""))
                        return true;
                if (firstOnly) return false;
            }
            return false;
        }

        static HashSet<string> errorSources;

        /// <summary>
        /// Every URP and Shader Graph shader falls back to a shader that paints the error pink. It has
        /// no pipeline tag, so without this check URP/Lit would seem to work in the built-in pipeline.
        /// </summary>
        static bool DrawsError(Shader shader, int subshader)
        {
            errorSources ??= new HashSet<string>(
                new[] { "Hidden/Core/FallbackError", "Hidden/Shader Graph/FallbackError", "Hidden/Universal Render Pipeline/FallbackError" }
                    .Select(Shader.Find).Where(s => s != null)
                    .SelectMany(s => Enumerable.Range(0, s.subshaderCount).Select(i => Source(s, i)))
                    .Where(s => s.Length > 0));
            return errorSources.Contains(Source(shader, subshader));
        }

        static string Source(Shader shader, int subshader)
        {
            // GetSubshader counts the ones of the fallback too, GetSerializedSubshader only its own.
            var data = UnityEditor.ShaderUtil.GetShaderData(shader)?.GetSubshader(subshader);
            return data == null || data.PassCount == 0 ? "" : data.GetPass(0).SourceCode ?? "";
        }

        /// <summary>
        /// A distortion shader reads the screen through GrabPass, which URP does not have:
        /// there it draws black. A shader with a SubShader of its own for URP is fine.
        /// </summary>
        static bool GrabsScreenOnlyInBuiltin(Shader shader)
        {
            var path = UnityEditor.AssetDatabase.GetAssetPath(shader);
            if (!path.EndsWith(".shader") || !System.IO.File.Exists(path)) return false;
            var source = System.IO.File.ReadAllText(path);
            return source.Contains("GrabPass") && !source.Contains("UniversalPipeline") && !source.Contains("UniversalRenderPipeline");
        }
    }
}
