export type NodeColor = "violet" | "blue" | "mint" | "amber" | "rose";
export interface Position3 {
  x: number;
  y: number;
  z: number;
}
export interface MapViewport {
  x: number;
  y: number;
  zoom: number;
}
export interface CameraView {
  position: [number, number, number];
  target: [number, number, number];
}
export interface IdeaSpace {
  id: string;
  title: string;
  favorite: boolean;
  archived: boolean;
  rootId: string;
  createdAt: string;
  updatedAt: string;
  viewport: MapViewport;
  camera: CameraView | null;
  /** Shown view: 2D map, 3D space or the world read as a document. */
  mode: WorldView;
}
export type WorldView = "map" | "space" | "document";
export interface IdeaNode {
  id: string;
  spaceId: string;
  parentId: string | null;
  title: string;
  document: string;
  color: NodeColor;
  position: Position3;
  coverId: string | null;
  createdAt: string;
  updatedAt: string;
}
export interface IdeaLink {
  id: string;
  spaceId: string;
  sourceId: string;
  targetId: string;
  label: string;
}
export interface IdeaAttachment {
  id: string;
  nodeId: string;
  hash: string;
  name: string;
  size: number;
  mime: string;
  hasPreview: boolean;
  createdAt: string;
}
export interface WorldSnapshot {
  spaces: IdeaSpace[];
  nodes: IdeaNode[];
  links: IdeaLink[];
  attachments: IdeaAttachment[];
  lastSpaceId: string | null;
}
export type WorldCommand =
  | { type: "space.create"; title: string }
  /** Archived worlds for good, with their stars, links and files (Settings). */
  | { type: "archive.purge" }
  /** Every world (Settings, delete all worlds). */
  | { type: "data.clear" }
  | {
      type: "space.update";
      id: string;
      title?: string;
      favorite?: boolean;
      archived?: boolean;
    }
  | { type: "space.select"; id: string }
  | {
      type: "space.view";
      id: string;
      viewport?: MapViewport;
      camera?: CameraView;
      mode?: WorldView;
    }
  | {
      type: "node.create";
      spaceId: string;
      parentId: string;
      title: string;
      position?: Position3;
    }
  | {
      type: "node.update";
      id: string;
      title?: string;
      document?: string;
      color?: NodeColor;
    }
  | { type: "node.move"; id: string; position: Position3 }
  /** Moves many nodes of one space at once (Arrange and its undo). */
  | {
      type: "nodes.move";
      spaceId: string;
      positions: { id: string; position: Position3 }[];
    }
  | { type: "node.reparent"; id: string; parentId: string }
  | { type: "node.delete"; id: string }
  | { type: "link.create"; sourceId: string; targetId: string; label?: string }
  | { type: "link.delete"; id: string }
  | { type: "attachment.remove"; id: string }
  | { type: "attachment.cover"; nodeId: string; attachmentId: string | null };
export interface WorldsClient {
  load(): Promise<WorldSnapshot>;
  execute(command: WorldCommand): Promise<WorldSnapshot>;
  addFiles(nodeId: string): Promise<WorldSnapshot | null>;
  dropFiles(nodeId: string, files: File[]): Promise<WorldSnapshot>;
  pasteImage(nodeId: string): Promise<WorldSnapshot | null>;
  openAttachment(id: string): Promise<void>;
}
declare global {
  interface Window {
    worlds: WorldsClient;
  }
}
