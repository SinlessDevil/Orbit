// Note → Markdown file. Frontmatter keeps what Markdown has no syntax for
// (labels, color, pin, dates); the body follows common Markdown with task
// lists (- [ ] / - [x]) and [[links]] as in Obsidian. Pure: no files here.
import type { Note } from "../contracts";

export { documentToMarkdown } from "../../../platform/text/markdown";
import { documentToMarkdown } from "../../../platform/text/markdown";

const yamlString = (value: string) => JSON.stringify(value);

/** Full Markdown file of a note: frontmatter, title, body, attachments. */
export function noteToMarkdown(
  note: Note,
  labelNames: string[],
  files: { name: string; path: string; image: boolean }[],
) {
  const front = [
    "---",
    "title: " + yamlString(note.title),
    "labels: [" + labelNames.map(yamlString).join(", ") + "]",
    "color: " + note.color,
    "pinned: " + note.pinned,
    "created: " + note.createdAt,
    "updated: " + note.updatedAt,
    "---",
    "",
    "",
  ];
  const title = note.title ? ["# " + note.title, ""] : [];
  const attachments = files.length
    ? [
        "",
        ...files.map(
          (f) =>
            (f.image ? "!" : "") +
            "[" +
            f.name.replace(/[[\]]/g, "") +
            "](" +
            encodeURI(f.path) +
            ")",
        ),
      ]
    : [];
  return (
    front.join("\n") +
    title.join("\n") +
    documentToMarkdown(note.document) +
    attachments.join("\n") +
    (attachments.length ? "\n" : "")
  );
}

/** A safe, readable file name (Windows-forbidden characters removed). */
export function markdownFileName(title: string, taken: Set<string>) {
  const base =
    title
      .replace(/[<>:"/\\|?*\u0000-\u001f]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 80)
      .replace(/[. ]+$/, "") || "Note";
  let name = base + ".md",
    n = 2;
  while (taken.has(name.toLocaleLowerCase())) name = base + " (" + n++ + ").md";
  taken.add(name.toLocaleLowerCase());
  return name;
}
