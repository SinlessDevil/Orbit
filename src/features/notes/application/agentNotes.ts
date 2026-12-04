// Agent use cases of Notes: notes written as Markdown (checklists, links),
// labels by name (a missing one is made), several notes in one transaction.
// Everything goes through the ordinary Notes commands. "Delete" is archive.
import type { NotesService } from "./service";
import type { NoteColor, NotesSnapshot } from "../contracts";
import { markdownToDocument } from "../../../platform/text/markdownToDocument";
import { explicitLink } from "../../../platform/links/markdownLinks";

export interface NotePlan {
  title?: string;
  text?: string;
  labels?: string[];
  color?: NoteColor;
  pinned?: boolean;
}

/** [[kind:id|Title]] by id, or [[Title]] of a note (also one made in this batch). */
function linker(s: NotesSnapshot, planned: Map<string, string>) {
  return (raw: string) => {
    const explicit = explicitLink(raw);
    if (explicit) return explicit;
    const key = raw.trim().toLocaleLowerCase();
    const id =
      planned.get(key) ??
      s.notes.find(
        (n) =>
          !n.isTemplate && !n.trashedAt && n.title.toLocaleLowerCase() === key,
      )?.id;
    return id ? { kind: "note", id, title: raw.trim().slice(0, 200) } : null;
  };
}

export function createNotes(
  notes: NotesService,
  plans: readonly NotePlan[],
  newId: () => string,
) {
  // Labels first (their ids are minted by the service), then the notes.
  const before = notes.load();
  // By lowercase name: "Дом" and "дом" are one label.
  const missing = new Map<string, string>();
  for (const plan of plans)
    for (const name of plan.labels ?? []) {
      const key = name.trim().toLocaleLowerCase();
      if (!before.labels.some((l) => l.name.toLocaleLowerCase() === key))
        if (!missing.has(key)) missing.set(key, name.trim());
    }
  const ids = plans.map(() => newId());
  const planned = new Map<string, string>();
  plans.forEach((p, i) => {
    if (p.title?.trim())
      planned.set(p.title.trim().toLocaleLowerCase(), ids[i]);
  });
  // Labels in one transaction, then the notes with pins and colors in one.
  const labelInputs = [...missing.values()].map((name) => ({
    type: "label.create",
    name,
  }));
  let state = notes.load();
  const run = () => {
    const withLabels = labelInputs.length
      ? notes.executeAll(labelInputs)
      : state;
    const byName = new Map(
      withLabels.labels.map((l) => [l.name.toLocaleLowerCase(), l.id]),
    );
    const link = linker(withLabels, planned);
    const commands: unknown[] = [];
    plans.forEach((plan, i) => {
      const id = ids[i];
      commands.push({
        type: "note.create",
        id,
        title: plan.title?.trim() ?? "",
        document: markdownToDocument(plan.text ?? "", { tasks: true, link }),
        labelIds: (plan.labels ?? [])
          .map((n) => byName.get(n.trim().toLocaleLowerCase()))
          .filter(Boolean),
      });
      if (plan.color && plan.color !== "default")
        commands.push({ type: "note.update", id, color: plan.color });
      if (plan.pinned) commands.push({ type: "note.pin", id, pinned: true });
    });
    state = notes.executeAll(commands);
  };
  try {
    run();
  } catch (error) {
    // The labels made for this batch go too, so a failed batch leaves nothing.
    const now = notes.load();
    const extra = now.labels.filter(
      (l) =>
        missing.has(l.name.toLocaleLowerCase()) &&
        !before.labels.some((b) => b.id === l.id),
    );
    if (extra.length)
      notes.executeAll(extra.map((l) => ({ type: "label.delete", id: l.id })));
    throw error;
  }
  return ids;
}

export interface NoteChange extends NotePlan {
  /** Replaces the labels when given. */
  labels?: string[];
}

export function changeNote(
  notes: NotesService,
  noteId: string,
  change: NoteChange,
) {
  const s = notes.load();
  const note = s.notes.find((n) => n.id === noteId && !n.isTemplate);
  if (!note) throw new Error("Заметка не найдена.");
  const commands: unknown[] = [];
  const known = new Map(
    s.labels.map((l) => [l.name.toLocaleLowerCase(), l.id]),
  );
  const missing = [
    ...new Map(
      (change.labels ?? [])
        .filter((n) => !known.has(n.trim().toLocaleLowerCase()))
        .map((n) => [n.trim().toLocaleLowerCase(), n.trim()]),
    ).values(),
  ];
  if (missing.length)
    notes.executeAll(
      missing.map((name) => ({ type: "label.create", name: name.trim() })),
    );
  const after = notes.load();
  const byName = new Map(
    after.labels.map((l) => [l.name.toLocaleLowerCase(), l.id]),
  );
  const update: Record<string, unknown> = { type: "note.update", id: noteId };
  if (change.title !== undefined) update.title = change.title;
  if (change.text !== undefined)
    update.document = markdownToDocument(change.text, {
      tasks: true,
      link: linker(after, new Map()),
    });
  if (change.color !== undefined) update.color = change.color;
  if (Object.keys(update).length > 2) commands.push(update);
  if (change.pinned !== undefined)
    commands.push({ type: "note.pin", id: noteId, pinned: change.pinned });
  if (change.labels)
    commands.push({
      type: "note.labels",
      id: noteId,
      labelIds: change.labels
        .map((n) => byName.get(n.trim().toLocaleLowerCase()))
        .filter(Boolean),
    });
  if (commands.length) notes.executeAll(commands);
}
