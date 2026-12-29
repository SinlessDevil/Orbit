using System;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering.Universal;
using UnityEngine.SceneManagement;

namespace Lab
{
    /// <summary>
    /// A temporary scene for one recording: dark background, a key light, an
    /// invisible ground and the camera, all on the lab layer. Disposing closes
    /// it (destroying everything in it) and leaves the user's scenes untouched.
    /// </summary>
    public sealed class LabStage : IDisposable
    {
        public const float GroundY = 0f;
        const float GroundSize = 2000f;

        public readonly Camera Camera;
        readonly BoxCollider groundCollider;

        /// <summary>Whether particles hit the ground; off while measuring how deep an effect falls.</summary>
        public bool SolidGround
        {
            set
            {
                groundCollider.enabled = value;
                Physics.SyncTransforms();
            }
        }
        readonly Scene scene;
        readonly Scene previousActive;
        readonly bool replaced;

        public LabStage()
        {
            previousActive = SceneManager.GetActiveScene();
            // Unity cannot add a scene next to an untitled one: replace it when it
            // holds nothing to lose (batchmode, or an empty untouched scene).
            replaced = SceneManager.sceneCount == 1 && string.IsNullOrEmpty(previousActive.path) &&
                       (Application.isBatchMode || !previousActive.isDirty);
            scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene,
                replaced ? NewSceneMode.Single : NewSceneMode.Additive);
            SceneManager.SetActiveScene(scene);
            // Soft even light for lit materials (confetti meshes, debris); unlit particles ignore it.
            RenderSettings.ambientMode = UnityEngine.Rendering.AmbientMode.Flat;
            RenderSettings.ambientLight = new Color(0.45f, 0.47f, 0.5f);
            RenderSettings.skybox = null;
            RenderSettings.fog = false;

            var cameraObject = new GameObject("Lab Camera") { layer = LabSettings.Layer };
            Camera = cameraObject.AddComponent<Camera>();
            Camera.clearFlags = CameraClearFlags.SolidColor;
            Camera.backgroundColor = LabSettings.Background;
            Camera.fieldOfView = LabSettings.FieldOfView;
            Camera.cullingMask = 1 << LabSettings.Layer;
            Camera.aspect = LabSettings.Width / (float)LabSettings.Height;
            Camera.allowHDR = false;
            Camera.allowMSAA = false;
            Camera.enabled = false;
            var data = cameraObject.AddComponent<UniversalAdditionalCameraData>();
            data.renderPostProcessing = false;
            data.antialiasing = AntialiasingMode.None;
            data.renderShadows = false;

            var lightObject = new GameObject("Lab Light") { layer = LabSettings.Layer };
            var light = lightObject.AddComponent<Light>();
            light.type = LightType.Directional;
            light.intensity = 1.1f;
            light.cullingMask = 1 << LabSettings.Layer;
            light.shadows = LightShadows.None;
            lightObject.transform.rotation = Quaternion.Euler(50f, -40f, 0f);

            // Invisible ground at y = 0: effects whose particles collide with the
            // world (a falling fireball that explodes on impact) need something to hit.
            var ground = new GameObject("Lab Ground") { layer = LabSettings.Layer };
            var box = groundCollider = ground.AddComponent<BoxCollider>();
            box.size = new Vector3(GroundSize, 1f, GroundSize);
            box.center = new Vector3(0f, GroundY - 0.5f, 0f);
            Physics.SyncTransforms();
        }

        /// <summary>Moves an object into this scene so it is closed with it.</summary>
        public void Adopt(GameObject go) => SceneManager.MoveGameObjectToScene(go, scene);

        public void Dispose()
        {
            if (replaced)
            {
                EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
                return;
            }
            if (previousActive.IsValid() && previousActive.isLoaded)
                SceneManager.SetActiveScene(previousActive);
            EditorSceneManager.CloseScene(scene, true);
        }
    }
}
