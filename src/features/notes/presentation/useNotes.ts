// Notes ViewModel: the open view, search and layout, the open note and the
// commands the views call. Views never talk to the bridge directly.
import { useMemo, useState } from "react";
import type {
  NoteColor,
  NotesClient,
  NotesCommand,
  NotesLinkPort,
} from "../contracts";
import { useNoteLibrary } from "./useNoteLibrary";
import type { AppInteractions } from "../../../app/presentation/interactions";
import type { SaveCoordinator } from "../../../app/presentation/SaveCoordinator";
import { createTranslator, type Language } from "../../../shared/i18n";
import { openExternalLink } from "../../../app/presentation/externalLinks";
import { EMPTY_RICH_DOCUMENT } from "../../../platform/text/document";
import { useNotesStore } from "./useNotesStore";
import { isBlank } from "../domain/rules";
import {
  labelCounts,
  selectNotes,
  viewCounts,
  type NotesView,
} from "./noteSelectors";

export type NotesLayout = "grid" | "list";

/** A Tiptap document with one paragraph per line of plain text. */
function documentFromText(text: string) {
  const lines = text.split(/\r?\n/);
  return JSON.stringify({
    type: "doc",
    content: lines.map((line) =>
      line
        ? { type: "paragraph", content: [{ type: "text", text: line }] }
        : { type: "paragraph" },
    ),
  });
}

export function useNotes(
  client: NotesClient,
  active: boolean,
  language: Language,
  interactions: AppInteractions,
  saves: SaveCoordinator,
  links: NotesLinkPort | null = null,
) {
  const store = useNotesStore(client, active, interactions, saves),
    t = createTranslator(language),
    { data } = store;
  const [view, setViewState] = useState<NotesView>({ kind: "all" }),
    [query, setQuery] = useState(""),
    [layout, setLayout] = useState<NotesLayout>("grid"),
    [openId, setOpenId] = useState<string | null>(null);
  const label =
    view.kind === "label" ? data.labels.find((l) => l.id === view.id) : null;
  // A deleted label falls back to all notes instead of an empty screen.
  const currentView: NotesView =
    view.kind === "label" && !label ? { kind: "all" } : view;
  const sections = useMemo(
    () => selectNotes(data, currentView, query),
    [data, currentView.kind, label?.id, query],
  );
  const counts = useMemo(
    () => ({ views: viewCounts(data), labels: labelCounts(data) }),
    [data],
  );
  const openNote = data.notes.find((n) => n.id === openId) || null;
  /** Saves pending text first so lifecycle changes never race a draft. */
  const run = async (c: NotesCommand) => {
    await store.sendDrafts();
    return store.execute(c);
  };
  const confirm = (title: string, description: string, submit: string) =>
    interactions.ask({
      title,
      description,
      confirm: true,
      danger: true,
      submit,
    });
  const create = async (text = "") => {
    const id = crypto.randomUUID();
    const s = await run({
      type: "note.create",
      id,
      document: text ? documentFromText(text) : EMPTY_RICH_DOCUMENT,
      labelIds: label ? [label.id] : [],
    });
    return s ? id : null;
  };
  const library = useNoteLibrary({
    client,
    run,
    enqueue: store.enqueue,
    flush: store.flush,
    open: setOpenId,
    showNotes: () => {
      if (currentView.kind !== "all" && currentView.kind !== "label")
        setViewState({ kind: "all" });
    },
    labelId: label?.id ?? null,
    links,
    interactions,
    t,
  });
  return {
    data,
    loaded: store.loaded,
    error: store.error,
    pending: store.pending,
    view: currentView,
    label,
    query,
    layout,
    sections,
    counts,
    openNote,
    attachmentsOf: (noteId: string) =>
      data.attachments.filter((a) => a.noteId === noteId),
    setQuery,
    setLayout,
    setView: (next: NotesView) => {
      setViewState(next);
      setQuery("");
    },
    actions: {
      ...library,
      retryLoad: store.retryLoad,
      /** New empty note, opened in the editor. */
      createAndOpen: async () => {
        if (currentView.kind !== "all" && currentView.kind !== "label")
          setViewState({ kind: "all" });
        const id = await create();
        if (id) setOpenId(id);
      },
      /** Quick capture: a note from the typed text, without opening it. */
      capture: async (text: string) =>
        Boolean(text.trim() && (await create(text))),
      open: (id: string) => setOpenId(id),
      /** Closes the editor; a note left blank is dropped, not kept empty. */
      close: async () => {
        const id = openId;
        setOpenId(null);
        const saved = (await store.sendDrafts()).filter((s) => s !== null),
          latest = saved.at(-1) || data,
          note = latest.notes.find((n) => n.id === id);
        if (
          note &&
          !note.trashedAt &&
          isBlank(
            note,
            latest.attachments.filter((a) => a.noteId === note.id).length,
          )
        )
          await store.execute({ type: "note.discard", id: note.id });
      },
      editTitle: (id: string, title: string) => store.saveDraft(id, { title }),
      editDocument: (id: string, document: string) =>
        store.saveDraft(id, { document }),
      setColor: (id: string, color: NoteColor) =>
        void run({ type: "note.update", id, color }),
      togglePin: (id: string, pinned: boolean) =>
        void run({ type: "note.pin", id, pinned }),
      setLabels: (id: string, labelIds: string[]) =>
        void run({ type: "note.labels", id, labelIds }),
      archive: (id: string, archived: boolean) =>
        void run({ type: "note.archive", id, archived }),
      trash: async (id: string) => {
        if (openId === id) setOpenId(null);
        const s = await run({ type: "note.trash", id });
        if (s) interactions.notify(t("Заметка перемещена в корзину."));
      },
      restore: (id: string) => void run({ type: "note.restore", id }),
      deleteForever: async (id: string) => {
        if (
          await confirm(
            t("Удалить заметку навсегда?"),
            t("Заметку и её вложения нельзя будет восстановить."),
            t("Удалить навсегда"),
          )
        ) {
          if (openId === id) setOpenId(null);
          await run({ type: "note.delete", id });
        }
      },
      emptyTrash: async () => {
        if (
          await confirm(
            t("Очистить корзину?"),
            t(
              "Все заметки в корзине будут удалены без возможности восстановления.",
            ),
            t("Очистить корзину"),
          )
        )
          await run({ type: "trash.empty" });
      },
      reorder: (ids: string[]) => run({ type: "notes.reorder", ids }),
      createLabel: async () => {
        const name = await interactions.ask({
          title: t("Новая метка"),
          label: t("Название"),
        });
        if (name) await run({ type: "label.create", name });
      },
      renameLabel: async (id: string, current: string) => {
        const name = await interactions.ask({
          title: t("Переименовать метку"),
          label: t("Название"),
          initial: current,
        });
        if (name && name !== current)
          await run({ type: "label.update", id, name });
      },
      recolorLabel: (id: string, color: NoteColor) =>
        void run({ type: "label.update", id, color }),
      deleteLabel: async (id: string, name: string) => {
        if (
          await confirm(
            t("Удалить метку «{name}»?", { name }),
            t("Заметки останутся, с них только снимется эта метка."),
            t("Удалить"),
          )
        )
          await run({ type: "label.delete", id });
      },
      addFiles: (id: string) => void store.enqueue(() => client.addFiles(id)),
      dropFiles: (id: string, files: File[]) =>
        void store.enqueue(() => client.dropFiles(id, files)),
      pasteImage: (id: string) =>
        void store.enqueue(async () => {
          const s = await client.pasteImage(id);
          if (!s) interactions.notify(t("В буфере обмена нет изображения."));
          return s;
        }),
      removeAttachment: (id: string) =>
        void run({ type: "attachment.remove", id }),
      setCover: (noteId: string, attachmentId: string | null) =>
        void run({ type: "attachment.cover", noteId, attachmentId }),
      openAttachment: (id: string) =>
        client.openAttachment(id).catch((e) => interactions.notify(String(e))),
      requestLink: (initial: string) =>
        interactions.ask({ title: t("Ссылка"), label: t("Адрес"), initial }),
      openExternal: (url: string) => openExternalLink(url, interactions.notify),
    },
  };
}
export type NotesViewModel = ReturnType<typeof useNotes>;
