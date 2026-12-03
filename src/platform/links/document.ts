// Validators of documents that may contain links (the `noteLink` node, named
// after where it started; stored documents keep that name).
import { LINK_KINDS, type LinkKind } from "./contracts";
import { richDocumentWith, type NodeAttrsCheck } from "../text/document";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Attributes of a link node: known kind, UUID id, short title. */
export const isLinkAttrs: NodeAttrsCheck = (a) =>
  LINK_KINDS.includes(a.kind as LinkKind) &&
  typeof a.id === "string" &&
  UUID.test(a.id) &&
  typeof a.title === "string" &&
  a.title.length <= 200;
/** Task descriptions and star texts: the shared base plus links. */
export const linkedDocument = richDocumentWith({ noteLink: isLinkAttrs });
