using UnityEngine;
using UnityEngine.Rendering;

namespace Lab
{
    /// <summary>
    /// Renders with the built-in pipeline for effects whose materials only work
    /// there, and goes back to the lab's URP asset afterwards. Nothing is saved:
    /// Restore puts the project settings back as they were.
    /// </summary>
    public static class LabPipelineSwitch
    {
        static bool switched;
        static RenderPipelineAsset savedDefault, savedQuality;

        public static void Use(bool builtin)
        {
            if (builtin == switched) return;
            if (builtin)
            {
                savedDefault = GraphicsSettings.defaultRenderPipeline;
                savedQuality = QualitySettings.renderPipeline;
                GraphicsSettings.defaultRenderPipeline = null;
                QualitySettings.renderPipeline = null;
                switched = true;
            }
            else
            {
                Restore();
            }
        }

        public static void Restore()
        {
            if (!switched) return;
            GraphicsSettings.defaultRenderPipeline = savedDefault;
            QualitySettings.renderPipeline = savedQuality;
            switched = false;
        }

        public static bool IsBuiltin => GraphicsSettings.currentRenderPipeline == null;
    }
}
