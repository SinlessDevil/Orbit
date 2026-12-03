import { memo, useEffect, useMemo, useState } from "react";
import {
  ReactFlow,
  ReactFlowProvider,
  Handle,
  Position,
  Controls,
  useNodesState,
  useViewport,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import type { ConstellationsViewModel } from "../presentation/useConstellations";
import type { IdeaNode, IdeaAttachment } from "../contracts";
import { planetColors } from "./palette";
import { documentText } from "../domain/rules";
import { thumbnailUrl } from "../../../platform/files/presentation/media";
import { useTranslator } from "../../../platform/localization/presentation/LanguageProvider";
type StarNode = Node<
  { idea: IdeaNode; cover?: IdeaAttachment; root: boolean },
  "star"
>;
const Star = memo(function Star({ data, selected }: NodeProps<StarNode>) {
  const zoom = useViewport().zoom;
  const cover = data.cover && thumbnailUrl(data.cover.hash, data.cover);
  return (
    <div
      className={"const-map-star " + (selected ? "selected" : "")}
      style={
        {
          "--planet-color": planetColors[data.idea.color],
        } as React.CSSProperties
      }
    >
      <Handle type="target" position={Position.Left} />
      <span className={"const-map-orb " + (data.root ? "root" : "")} />
      <strong>{data.idea.title}</strong>
      {zoom > 0.75 && cover && <img src={cover} alt="" draggable={false} />}
      {zoom > 1.1 && documentText(data.idea.document) && (
        <span>{documentText(data.idea.document).slice(0, 100)}</span>
      )}
      <Handle type="source" position={Position.Right} />
    </div>
  );
});
const nodeTypes = { star: Star };
export function MapCanvas({ vm }: { vm: ConstellationsViewModel }) {
  return (
    <ReactFlowProvider>
      <Inner vm={vm} />
    </ReactFlowProvider>
  );
}
function Inner({ vm }: { vm: ConstellationsViewModel }) {
  const t = useTranslator(),
    initial = useMemo<StarNode[]>(
      () =>
        vm.nodes.map((n) => ({
          id: n.id,
          type: "star",
          position: { x: n.position.x, y: n.position.y },
          selected: n.id === vm.selected?.id,
          data: {
            idea: n,
            root: n.id === vm.space!.rootId,
            cover: vm.data.attachments.find((a) => a.id === n.coverId),
          },
        })),
      [vm.nodes, vm.selected?.id, vm.data.attachments],
    );
  const [nodes, setNodes, onNodesChange] = useNodesState(initial);
  useEffect(() => setNodes(initial), [initial]);
  const edges = vm.nodes
    .filter((n) => n.parentId && vm.nodes.some((p) => p.id === n.parentId))
    .map((n) => ({
      id: "parent-" + n.id,
      source: n.parentId!,
      target: n.id,
      type: "default",
      style: { stroke: "#8994bd66" },
    }))
    .concat(
      vm.links.map((l) => ({
        id: l.id,
        source: l.sourceId,
        target: l.targetId,
        type: "default",
        style: { stroke: "#be9ce9aa" },
      })),
    );
  return (
    <div className="const-map-canvas">
      <ReactFlow<StarNode>
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onNodeClick={(_e, n) => vm.actions.select(n.id)}
        onNodeDoubleClick={(_e, n) => vm.actions.enter(n.id)}
        onNodeDragStop={(_e, n) =>
          void vm.actions.moveNode(n.id, {
            x: n.position.x,
            y: n.position.y,
            z: n.data.idea.position.z,
          })
        }
        onConnect={(c) => {
          if (c.source && c.target) void vm.actions.connect(c.source, c.target);
        }}
        onMoveEnd={(_e, v) => vm.actions.saveViewport(v)}
        fitView={
          vm.space!.viewport.x === 0 &&
          vm.space!.viewport.y === 0 &&
          vm.space!.viewport.zoom === 1
        }
        defaultViewport={vm.space!.viewport}
        minZoom={0.08}
        maxZoom={3}
        fitViewOptions={{ padding: 0.4, maxZoom: 1.2 }}
        data-theme="dark"
        deleteKeyCode={null}
      >
        <Controls showInteractive={false} />
      </ReactFlow>
      <div className="const-navigation-hint">
        {t(
          "Фон — перемещение · колесо — приближение · двойной щелчок — внутрь ветки",
        )}
      </div>
    </div>
  );
}
