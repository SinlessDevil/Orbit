import type {
  ConstellationCommand,
  ConstellationSnapshot,
  IdeaAttachment,
  IdeaNode,
  IdeaSpace,
} from "../contracts";
import type { ImportedFile } from "../../../platform/files/contracts";
export type {
  ImportedFile,
  FileStoragePort,
} from "../../../platform/files/contracts";
export interface ConstellationsRepository {
  transaction<T>(operation: () => T): T;
  snapshot(): ConstellationSnapshot;
  getNode(id: string): IdeaNode;
  getSpace(id: string): IdeaSpace;
  getAttachment(id: string): IdeaAttachment;
  apply(command: ConstellationCommand): void;
  insertSpace(space: IdeaSpace, root: IdeaNode): void;
  insertNode(node: IdeaNode): void;
  deleteNodes(ids: ReadonlySet<string>): void;
  addAttachment(nodeId: string, file: ImportedFile): void;
}
