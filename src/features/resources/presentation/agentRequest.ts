// The request copied from an item's card for an agent in a Unity project: a
// complete instruction built from the item's manifest — where its files are
// on disk, which shared files to take, where they go, the GUID rule, the
// pipeline, shaders, prefab and note — so the agent copies without searching
// the disk or reading other guides.
import {
  INSTRUCTION_FILE,
  SHARED_FOLDER,
  type ListedResourceItem,
  type ResourceFile,
  type ResourceShader,
} from "../contracts";

type Translate = (m: string, v?: Record<string, string>) => string;

export interface AgentRequestInput {
  item: ListedResourceItem;
  /** The item's files as its manifest lists them. */
  files: readonly ResourceFile[];
  catalog: { id: string; title: string; hasInstruction: boolean };
  /** The library's absolute path, as main gives it (its own separators). */
  libraryPath: string;
}

export function agentRequest(input: AgentRequestInput, t: Translate) {
  const { item, files, catalog, libraryPath } = input;
  const sep = libraryPath.includes("\\") ? "\\" : "/";
  const inLibrary = (...parts: string[]) =>
    [libraryPath.replace(/[\\/]+$/, ""), ...parts]
      .join(sep)
      .replace(/[\\/]/g, sep);
  const folderName = item.id.slice(item.id.lastIndexOf("/") + 1);
  const shared = files.filter((f) => f.shared).map((f) => f.path);
  const lines = [
    t(
      "Положи ресурс «{name}» из библиотеки Orbit в мой Unity-проект. Всё нужное перечислено ниже: диск искать не надо.",
      { name: item.name },
    ),
    "",
    t(
      "Папка эффектов: Assets/FX/. Если в проекте эффекты уже лежат в другой папке, используй её.",
    ),
    "",
    t(
      "1. Скопируй содержимое папки {from} вместе с .meta в <папка эффектов>/{name}/, сохраняя вложенные папки. Не копируй manifest.json, preview.*, poster.* и папку variants/.",
      { from: inLibrary(catalog.id, item.id), name: folderName },
    ),
  ];
  if (shared.length) {
    lines.push(
      t(
        "2. Из {from} скопируй вместе с .meta только эти файлы, в <папка эффектов>/_Shared/ с тем же путём. Остальное в этой папке не трогай: это файлы других ресурсов.",
        { from: inLibrary(catalog.id, SHARED_FOLDER) },
      ),
      ...shared.map((path) => "   - " + path),
    );
  }
  lines.push(
    t(
      "{n}. Перед копированием каждого файла поищи его GUID (из .meta) в .meta-файлах под Assets/ проекта. Нашёлся — файл уже есть, пропусти его. Файлы проекта не перезаписывай: если путь занят файлом с другим GUID, пропусти и сообщи.",
      { n: shared.length ? "3" : "2" },
    ),
    "",
  );
  if (item.pipeline)
    lines.push(
      t(
        "Пайплайн ресурса: {0}. Если проект на другом (URP, Built-in, HDRP по Packages/manifest.json), сначала скажи мне.",
        { "0": item.pipeline },
      ),
    );
  const shaders = shaderLine(item.shaders, t);
  if (shaders) lines.push(shaders);
  if (files.some((f) => f.kind === "script"))
    lines.push(
      t(
        "Есть скрипты: если в проекте уже есть класс с таким именем, не копируй его, а сообщи. После копирования проверь, что проект компилируется.",
      ),
    );
  if (item.prefab)
    lines.push(
      t("Префаб для сцены: <папка эффектов>/{name}/{prefab}.", {
        name: folderName,
        prefab: item.prefab,
      }),
    );
  const variants = item.variants.filter((v) => v.prefab).map((v) => v.name);
  if (variants.length > 1)
    lines.push(
      t("Варианты (другие префабы в той же папке): {0}.", {
        "0": variants.join(", "),
      }),
    );
  if (item.note.trim())
    lines.push(t("Заметка ресурса: {0}", { "0": item.note.trim() }));
  if (catalog.hasInstruction)
    lines.push(
      t("Особые случаи — в инструкции каталога: {0}", {
        "0": inLibrary(catalog.id, INSTRUCTION_FILE),
      }),
    );
  lines.push(
    t(
      "В отчёте: куда положил, сколько файлов скопировано и пропущено (какие общие уже были), пайплайн и компиляция.",
    ),
  );
  return lines.join("\n");
}

/** The shaders, grouped by where they come from (nothing for an old manifest). */
function shaderLine(
  shaders: readonly ResourceShader[] | undefined,
  t: Translate,
) {
  if (!shaders?.length) return "";
  const of = (source: ResourceShader["source"]) =>
    shaders.filter((s) => s.source === source).map((s) => s.name);
  const parts: [string[], string][] = [
    [of("builtin"), t("встроенные, копировать нечего")],
    [of("file"), t("файлами ресурса, копируются вместе с ним")],
    [of("package"), t("из пакета, в проекте должен быть этот пакет")],
    [of("missing"), t("отсутствуют, такие материалы будут розовыми")],
  ];
  const text = parts
    .filter(([names]) => names.length)
    .map(([names, what]) => names.join(", ") + " — " + what)
    .join("; ");
  return t("Шейдеры: {0}. Открывать .mat не нужно.", { "0": text });
}
