// Camera of the 3D space: restores the saved view, fits the cluster, flies
// to the focused node and runs zoom/fit actions from the overlay buttons.
// Committed camera changes are reported through onCamera.
import { useEffect, useRef, type ComponentRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import type { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import type { CameraView, IdeaNode } from "../contracts";
import { vector } from "./SpaceLabels";

export type CameraAction = { type: "fit" | "in" | "out"; revision: number };

export function CameraRig({
  controls,
  nodes,
  saved,
  focus,
  action,
  onCamera,
}: {
  controls: React.RefObject<ComponentRef<typeof OrbitControls> | null>;
  nodes: IdeaNode[];
  saved: CameraView | null;
  focus: { id: string; revision: number } | null;
  action: CameraAction;
  onCamera: (camera: CameraView) => void;
}) {
  const { camera, invalidate } = useThree(),
    animation = useRef<{
      from: THREE.Vector3;
      to: THREE.Vector3;
      targetFrom: THREE.Vector3;
      targetTo: THREE.Vector3;
      at: number;
    } | null>(null),
    initialized = useRef(false),
    latest = useRef({ onCamera, nodes });
  latest.current = { onCamera, nodes };
  function fit() {
    const points = latest.current.nodes.map((n) => vector(n.position));
    const box = new THREE.Box3().setFromPoints(points),
      center = box.isEmpty()
        ? new THREE.Vector3()
        : box.getCenter(new THREE.Vector3()),
      radius = box.isEmpty()
        ? 1
        : Math.max(1, box.getSize(new THREE.Vector3()).length() / 2);
    const perspective = camera as THREE.PerspectiveCamera,
      vertical = THREE.MathUtils.degToRad(perspective.fov),
      horizontal = 2 * Math.atan(Math.tan(vertical / 2) * perspective.aspect),
      distance = Math.max(
        12,
        (radius / Math.sin(Math.min(vertical, horizontal) / 2)) * 1.3,
      );
    return {
      target: center,
      position: center
        .clone()
        .add(
          new THREE.Vector3(0, 0.25, 1).normalize().multiplyScalar(distance),
        ),
    };
  }
  function fly(position: THREE.Vector3, target: THREE.Vector3) {
    const c = controls.current;
    if (!c) return;
    animation.current = {
      from: camera.position.clone(),
      to: position,
      targetFrom: c.target.clone(),
      targetTo: target,
      at: performance.now(),
    };
    invalidate();
  }
  useEffect(() => {
    const c = controls.current;
    if (!c || initialized.current) return;
    initialized.current = true;
    const view = saved
      ? {
          position: new THREE.Vector3(...saved.position),
          target: new THREE.Vector3(...saved.target),
        }
      : fit();
    camera.position.copy(view.position);
    c.target.copy(view.target);
    c.update();
    invalidate();
  }, []);
  useEffect(() => {
    if (!focus) return;
    const n = latest.current.nodes.find((n) => n.id === focus.id);
    if (!n) return;
    const target = vector(n.position),
      c = controls.current;
    if (!c) return;
    const direction = camera.position.clone().sub(c.target).normalize();
    fly(
      target.clone().add(direction.multiplyScalar(n.parentId ? 6 : 8)),
      target,
    );
  }, [focus?.revision, focus?.id]);
  useEffect(() => {
    if (!initialized.current || action.revision === 0) return;
    const c = controls.current;
    if (!c) return;
    if (action.type === "fit") {
      const v = fit();
      fly(v.position, v.target);
    } else {
      const delta = camera.position
        .clone()
        .sub(c.target)
        .multiplyScalar(action.type === "in" ? 0.72 : 1.4);
      fly(c.target.clone().add(delta), c.target.clone());
    }
  }, [action.revision]);
  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    const start = () => {
      animation.current = null;
    };
    c.addEventListener("start", start);
    return () => {
      c.removeEventListener("start", start);
    };
  }, []);
  useFrame(() => {
    const a = animation.current,
      c = controls.current;
    if (!a || !c) return;
    const progress = Math.min(1, (performance.now() - a.at) / 650),
      ease = 1 - (1 - progress) ** 3;
    camera.position.lerpVectors(a.from, a.to, ease);
    c.target.lerpVectors(a.targetFrom, a.targetTo, ease);
    c.update();
    if (progress < 1) invalidate();
    else {
      animation.current = null;
      latest.current.onCamera({
        position: camera.position.toArray() as [number, number, number],
        target: c.target.toArray() as [number, number, number],
      });
    }
  });
  return null;
}
