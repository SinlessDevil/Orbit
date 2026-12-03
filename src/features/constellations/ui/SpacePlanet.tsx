// One idea in the 3D space: a glowing sphere sized by role (root, hub, leaf)
// that can be selected, entered and dragged; the dragged XYZ is committed
// through onMove. View state only.
import { useEffect, useMemo, useRef, useState } from "react";
import { useThree, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import type { IdeaNode, Position3 } from "../contracts";
import { planetColors } from "./palette";
import { GlowSprite } from "./SpaceEffects";
import { vector } from "./SpaceLabels";

export function Planet({
  node,
  selected,
  root,
  hub,
  onSelect,
  onEnter,
  onMove,
  onDragging,
}: {
  node: IdeaNode;
  selected: boolean;
  root: boolean;
  hub: boolean;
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
    radius = root ? 0.5 : hub ? 0.34 : 0.2,
    color = planetColors[node.color],
    core = useMemo(
      () =>
        "#" +
        new THREE.Color(color)
          .lerp(new THREE.Color("#ffffff"), 0.6)
          .getHexString(),
      [color],
    );
  useEffect(() => {
    if (!drag.current) setPosition(vector(node.position));
  }, [node.position.x, node.position.y, node.position.z]);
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
        {/* Invisible hit target keeps small stars easy to click and drag. */}
        <sphereGeometry args={[Math.max(radius, 0.42), 16, 12]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      <mesh raycast={() => {}}>
        <sphereGeometry args={[radius * 0.62, 32, 24]} />
        <meshBasicMaterial color={core} />
      </mesh>
      <GlowSprite color={core} scale={radius * 3.4} opacity={0.95} />
      <GlowSprite
        color={color}
        scale={radius * (selected ? 14 : 11)}
        opacity={selected ? 0.95 : 0.75}
      />
      <GlowSprite
        color={color}
        scale={radius * 30}
        opacity={root ? 0.22 : hub ? 0.16 : 0.07}
      />
      {(root || hub || selected) && (
        <GlowSprite
          kind="ring"
          color={color}
          scale={radius * (selected ? 6.4 : 5.2)}
          opacity={selected ? 0.85 : 0.35}
        />
      )}
    </group>
  );
}
