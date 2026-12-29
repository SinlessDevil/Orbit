using UnityEngine;

namespace Lab
{
    /// <summary>
    /// Places a perspective camera above and to the side of the effect so that
    /// every corner of the space its particles cover fits in the frame.
    /// </summary>
    public static class LabFraming
    {
        public static void Frame(Camera camera, Bounds bounds)
        {
            var rotation = Quaternion.Euler(LabSettings.Pitch, LabSettings.Yaw, 0f);
            var right = rotation * Vector3.right;
            var up = rotation * Vector3.up;
            var forward = rotation * Vector3.forward;

            var tanV = Mathf.Tan(camera.fieldOfView * 0.5f * Mathf.Deg2Rad) * LabSettings.Fill;
            var tanH = tanV * camera.aspect;

            // Center on the middle of the box as the camera sees it, not the world center.
            var min = new Vector2(float.MaxValue, float.MaxValue);
            var max = new Vector2(float.MinValue, float.MinValue);
            foreach (var corner in Corners(bounds))
            {
                var rel = corner - bounds.center;
                var p = new Vector2(Vector3.Dot(rel, right), Vector3.Dot(rel, up));
                min = Vector2.Min(min, p);
                max = Vector2.Max(max, p);
            }
            var mid = (min + max) * 0.5f;
            var target = bounds.center + right * mid.x + up * mid.y;

            var distance = 0f;
            foreach (var corner in Corners(bounds))
            {
                var rel = corner - target;
                var x = Mathf.Abs(Vector3.Dot(rel, right));
                var y = Mathf.Abs(Vector3.Dot(rel, up));
                var z = Vector3.Dot(rel, forward);
                distance = Mathf.Max(distance, x / tanH - z, y / tanV - z);
            }
            distance = Mathf.Max(distance, 0.5f);

            camera.transform.SetPositionAndRotation(target - forward * distance, rotation);
            var depth = bounds.extents.magnitude;
            camera.nearClipPlane = Mathf.Max(0.01f, (distance - depth) * 0.5f);
            camera.farClipPlane = distance + depth * 40f + 100f;
        }

        static Vector3[] Corners(Bounds b)
        {
            var c = new Vector3[8];
            for (var i = 0; i < 8; i++)
                c[i] = new Vector3(
                    (i & 1) == 0 ? b.min.x : b.max.x,
                    (i & 2) == 0 ? b.min.y : b.max.y,
                    (i & 4) == 0 ? b.min.z : b.max.z);
            return c;
        }
    }
}
