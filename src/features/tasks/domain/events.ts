// Card activity events. Stored as versioned JSON in `activity.message` so the
// renderer formats them in the current language. Records written by 0.2.0 and earlier
// are plain Russian sentences; they are kept unchanged and shown as legacy text.

export type CardEvent =
  | { type: "created" }
  | { type: "completed" }
  | { type: "reopened" }
  | { type: "archived" }
  | { type: "restored" }
  | { type: "renamed" }
  | { type: "dueSet"; due: string }
  | { type: "dueCleared" }
  | { type: "moved"; list: string }
  | { type: "copiedFrom"; card: string }
  | { type: "templateCreated" }
  | { type: "checklistAdded"; title: string }
  | { type: "checklistRemoved"; title: string }
  | { type: "attachmentAdded"; name: string }
  | { type: "attachmentRemoved"; name: string };

const PARAMS: Record<CardEvent["type"], string | null> = {
  created: null,
  completed: null,
  reopened: null,
  archived: null,
  restored: null,
  renamed: null,
  dueSet: "due",
  dueCleared: null,
  moved: "list",
  copiedFrom: "card",
  templateCreated: null,
  checklistAdded: "title",
  checklistRemoved: "title",
  attachmentAdded: "name",
  attachmentRemoved: "name",
};

export function encodeCardEvent(event: CardEvent): string {
  return JSON.stringify({ v: 1, ...event });
}

/** Returns the event, or null for legacy text and anything malformed. */
export function decodeCardEvent(message: string): CardEvent | null {
  if (!message.startsWith("{")) return null;
  try {
    const value = JSON.parse(message) as Record<string, unknown>;
    if (value.v !== 1 || typeof value.type !== "string") return null;
    if (!Object.hasOwn(PARAMS, value.type)) return null;
    const param = PARAMS[value.type as CardEvent["type"]];
    if (param && typeof value[param] !== "string") return null;
    const { v: _version, ...event } = value;
    return event as CardEvent;
  } catch {
    return null;
  }
}
