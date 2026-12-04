// [[kind:id|Title]] in an agent's Markdown → the attributes of a link node
// (a note, card, star or design by its id). Sections add their own lookups,
// such as Notes resolving [[Title]] to a note with that title.
import { LINK_KINDS, type LinkKind } from "./contracts";
import type { LinkNodeAttrs } from "../text/markdownToDocument";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function explicitLink(raw: string): LinkNodeAttrs | null {
  const m = /^([a-z]+):([0-9a-f-]{36})(?:\|(.*))?$/i.exec(raw);
  if (!m || !LINK_KINDS.includes(m[1] as LinkKind) || !UUID.test(m[2]))
    return null;
  const title = (m[3] ?? "").trim().slice(0, 200);
  return { kind: m[1], id: m[2], title: title || m[1] };
}
