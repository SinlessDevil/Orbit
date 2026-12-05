// One idea in the 3D space: an invisible sphere sized by role (root, hub,
// leaf) that can be selected, entered and dragged; the dragged XYZ is
// committed through onMove. The star itself is drawn with all the others by
// <StarVisuals>, which reads where this one shows it from `positions`.
// View state only.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useThree, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import type { IdeaNode, Position3 } from "../contracts";
import { vector } from "./SpaceLabels";
import { starRadius, type StarPositions } from "./SpaceStars";

export function Planet({
  node,
  root,
  hub,
  positions,
  onSelect,
  onEnter,
  onMove,
  onDragging,
}: {
  node: IdeaNode;
  root: boolean;
  hub: boolean;
  positions: StarPositions;
  onSelect: (id: string) => void;
  onEnter: (id: string) => void;
  onMove: (id: string, p: Position3) => Promise<unknown>;
  onDragging: (value: boolean) => void;
}) {
  const { camera, invalidate } = useThree(),
    [position, setPosition] = useState(() => vector(node.position)),
    drag = useRef<{
      plane: THREE.Plane;
      offset: THREE.Vector3;
      startX: number;
      startY: number;
    } | null>(null),
    radius = starRadius(root, hub);
  useEffect(() => {
    if (!drag.current) setPosition(vector(node.position));
  }, [node.position.x, node.position.y, node.position.z]);
  useLayoutEffect(() => {
    const shown = positions.current;
    shown.set(node.id, position);
    return () => {
      if (shown.get(node.id) === position) shown.delete(node.id);
    };
  }, [positions, node.id, position]);
  function down(e: ThreeEvent<PointerEvent>) {
    if (e.button !== 0) return;
    e.stopPropagation();
    drag.current = {
      plane: new THREE.Plane().setFromNormalAndCoplanarPoint(
        camera.getWorldDirection(new THREE.Vector3()),
        position,
      ),
      offset: e.point.clone().sub(position),
      startX: e.clientX,
      startY: e.clientY,
    };
    (
      e.target as unknown as { setPointerCapture: (id: number) => void }
    ).setPointerCapture(e.pointerId);
    onDragging(true);
  }
  function move(e: ThreeEvent<PointerEvent>) {
    if (!drag.current) return;
    e.stopPropagation();
    if (
      Math.hypot(
        e.clientX - drag.current.startX,
        e.clientY - drag.current.startY,
      ) < 4
    )
      return;
    const p = e.ray.intersectPlane(drag.current.plane, new THREE.Vector3());
    if (p) {
      setPosition(p.sub(drag.current.offset));
      invalidate();
    }
  }
  function up(e: ThreeEvent<PointerEvent>) {
    const start = drag.current;
    if (!start) return;
    e.stopPropagation();
    drag.current = null;
    onDragging(false);
    (
      e.target as unknown as { releasePointerCapture: (id: number) => void }
    ).releasePointerCapture(e.pointerId);
    if (Math.hypot(e.clientX - start.startX, e.clientY - start.startY) >= 4)
      void onMove(node.id, {
        x: position.x * 50,
        y: -position.y * 50,
        z: position.z * 50,
      });
  }
  return (
    <group position={position}>
      <mesh
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={() => {
          drag.current = null;
          onDragging(false);
          setPosition(vector(node.position));
        }}
        onClick={(e) => {
          e.stopPropagation();
          if (e.delta < 4) onSelect(node.id);
        }}
        onDoubleClick={(e) => {
          e.stopPropagation();
          onEnter(node.id);
        }}
      >
        {/* Hit target only (not drawn): keeps small stars easy to click and drag. */}
        <sphereGeometry args={[Math.max(radius, 0.42), 16, 12]} />
        <meshBasicMaterial visible={false} />
      </mesh>
    </group>
  );
}
