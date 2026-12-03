// Editor features of a note: checklists (task list) and links to other notes,
// task cards, world stars and designs (the shared link node from
// platform/links).
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { LinkNode } from "../../../platform/links/ui/LinkNode";

/** Created once: the editor reads extensions when a session starts. */
export const NOTE_EDITOR_EXTENSIONS = [
  TaskList,
  TaskItem.configure({ nested: true }),
  LinkNode,
];
