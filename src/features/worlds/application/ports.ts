import type {
  WorldCommand,
  WorldSnapshot,
  IdeaAttachment,
  IdeaNode,
  IdeaSpace,
} from "../contracts";
import type { ImportedFile } from "../../../platform/files/contracts";
export type {
  ImportedFile,
  FileStoragePort,
} from "../../../platform/files/contracts";
export interface WorldsRepository {
  transaction<T>(operation: () => T): T;
  snapshot(): WorldSnapshot;
  getNode(id: string): IdeaNode;
  getSpace(id: string): IdeaSpace;
  getAttachment(id: string): IdeaAttachment;
  apply(command: WorldCommand): void;
  insertSpace(space: IdeaSpace, root: IdeaNode): void;
  insertNode(node: IdeaNode): void;
  deleteNodes(ids: ReadonlySet<string>): void;
  /** Worlds with their stars, links and file links; a last world that is gone is forgotten. */
  deleteSpaces(ids: readonly string[]): void;
  addAttachment(nodeId: string, file: ImportedFile): void;
}
