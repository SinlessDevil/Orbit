using System.IO;
using UnityEditor;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

namespace Lab
{
    /// <summary>
    /// One-time project setup for the VFX lab: a URP asset with the Universal
    /// renderer, assigned to Graphics and every quality level, linear color.
    /// Run from the menu or in batchmode: -executeMethod Lab.LabSetup.Run
    /// </summary>
    public static class LabSetup
    {
        const string SettingsFolder = "Assets/Lab/Settings";
        const string RendererPath = SettingsFolder + "/Lab_Renderer.asset";
        const string PipelinePath = SettingsFolder + "/Lab_URP.asset";
        const string PostProcessDataPath =
            "Packages/com.unity.render-pipelines.universal/Runtime/Data/PostProcessData.asset";

        [MenuItem("Lab/Setup URP")]
        public static void Run()
        {
            Directory.CreateDirectory(SettingsFolder);

            var renderer = AssetDatabase.LoadAssetAtPath<UniversalRendererData>(RendererPath);
            if (renderer == null)
            {
                renderer = ScriptableObject.CreateInstance<UniversalRendererData>();
                renderer.postProcessData =
                    AssetDatabase.LoadAssetAtPath<PostProcessData>(PostProcessDataPath);
                AssetDatabase.CreateAsset(renderer, RendererPath);
            }

            var pipeline = AssetDatabase.LoadAssetAtPath<UniversalRenderPipelineAsset>(PipelinePath);
            if (pipeline == null)
            {
                pipeline = UniversalRenderPipelineAsset.Create(renderer);
                AssetDatabase.CreateAsset(pipeline, PipelinePath);
            }

            GraphicsSettings.defaultRenderPipeline = pipeline;
            var current = QualitySettings.GetQualityLevel();
            for (var i = 0; i < QualitySettings.names.Length; i++)
            {
                QualitySettings.SetQualityLevel(i, false);
                QualitySettings.renderPipeline = pipeline;
            }
            QualitySettings.SetQualityLevel(current, false);

            PlayerSettings.colorSpace = ColorSpace.Linear;
            AssetDatabase.SaveAssets();

            Debug.Log($"[Lab] URP ready: {PipelinePath} " +
                      $"(renderer {renderer.name}, post-process data {(renderer.postProcessData != null ? "set" : "missing")})");
        }
    }
}
