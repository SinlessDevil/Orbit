// Resources: the library is ordinary folders under data/library. A manifest
// is read tolerantly (a broken one is reported, not fatal), paths stay inside
// the library, tags and note edits keep the lab's own fields, a catalog name
// is one safe folder, and the preview protocol serves only previews.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { ResourcesService } from "../src/features/resources/application/service";
import { createLibraryStore } from "../src/features/resources/infrastructure/fsLibraryStore";
import {
  byteRange,
  libraryMediaFile,
  serveLibraryMedia,
} from "../src/features/resources/infrastructure/libraryMedia";
import {
  catalogFolder,
  fileKind,
  normalizeTags,
  safeRelative,
} from "../src/features/resources/domain/manifest";
import {
  groupByPack,
  visibleItems,
} from "../src/features/resources/presentation/resourceSelectors";

function withLibrary(run: (root: string) => Promise<void>) {
  return async () => {
    const root = path.resolve("work", "resources-" + randomUUID(), "library");
    try {
      await run(root);
    } finally {
      fs.rmSync(path.dirname(root), { recursive: true, force: true });
    }
  };
}
function write(file: string, text: string | Uint8Array) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}
const service = (root: string) =>
  new ResourcesService(createLibraryStore(root), () => "ru");

/** A small FX catalog: two effects of one pack, one broken, shared files. */
function seed(root: string) {
  const fx = path.join(root, "FX");
  write(path.join(fx, "catalog.json"), JSON.stringify({ title: "FX" }));
  write(path.join(fx, "instruction.md"), "# FX\n\nКак переносить.");
  write(path.join(fx, "_Shared", "Textures", "Spark.png"), "png");
  write(path.join(fx, "_Shared", "Textures", "Spark.png.meta"), "meta");
  write(path.join(fx, "_Shared", "Shaders", "Unused.shader"), "x");
  write(
    path.join(fx, "Cartoon FX", "Electric Explosion", "manifest.json"),
    JSON.stringify({
      format: 1,
      name: "Electric Explosion",
      pack: "Cartoon FX",
      pipeline: "URP",
      duration: 1.6,
      loop: false,
      tags: ["электричество", " Взрыв ", "взрыв"],
      preview: "preview.webm",
      poster: "poster.png",
      labField: { keep: true },
      variants: [{ name: "Green", preview: "green.gif" }],
      files: [
        { path: "Electric Explosion.prefab", guid: "A".repeat(32) },
        { path: "Textures/Spark.png", shared: true },
      ],
    }),
  );
  write(path.join(fx, "Cartoon FX", "Electric Explosion", "preview.webm"), "v");
  write(path.join(fx, "Cartoon FX", "Electric Explosion", "poster.png"), "p");
  write(
    path.join(
      fx,
      "Cartoon FX",
      "Electric Explosion",
      "Electric Explosion.prefab",
    ),
    "prefab",
  );
  // No files list: the folder's own files are listed; no preview file.
  write(
    path.join(fx, "Sparks", "Sparks 3", "manifest.json"),
    JSON.stringify({
      name: "Sparks 3",
      pack: "Sparks",
      loop: true,
      preview: "missing.gif",
    }),
  );
  write(path.join(fx, "Sparks", "Sparks 3", "Sparks 3.prefab"), "prefab");
  write(path.join(fx, "Sparks", "Sparks 3", "Sparks 3.prefab.meta"), "meta");
  write(path.join(fx, "Sparks", "Sparks 3", "Mat.mat"), "mat");
  write(path.join(fx, "Broken", "manifest.json"), "{ not json");
  write(
    path.join(fx, "Escape", "manifest.json"),
    JSON.stringify({ name: "Escape", preview: "../../../secret.png" }),
  );
}

test(
  "a catalog lists its items, shared files with uses and broken folders",
  withLibrary(async (root) => {
    seed(root);
    const snapshot = await service(root).load();
    assert.equal(snapshot.catalogs.length, 1);
    const fx = snapshot.catalogs[0];
    assert.equal(fx.title, "FX");
    assert.equal(fx.hasInstruction, true);
    assert.deepEqual(
      fx.items.map((i) => i.id),
      ["Cartoon FX/Electric Explosion", "Sparks/Sparks 3"],
    );
    const [electric, sparks] = fx.items;
    assert.deepEqual(electric.tags, ["электричество", "Взрыв"]);
    assert.equal(electric.preview?.kind, "video");
    assert.equal(
      electric.preview?.url,
      "room://library/FX/Cartoon%20FX/Electric%20Explosion/preview.webm",
    );
    assert.match(electric.poster ?? "", /poster\.png$/);
    // A variant whose file is missing has no media, but stays listed.
    assert.deepEqual(
      electric.variants.map((v) => [v.name, v.preview]),
      [["Green", null]],
    );
    assert.deepEqual(
      electric.files.map((f) => [f.path, f.kind, f.shared]),
      [
        ["Electric Explosion.prefab", "prefab", false],
        ["Textures/Spark.png", "texture", true],
      ],
    );
    assert.equal(electric.files[0].guid, "a".repeat(32));
    assert.equal(sparks.preview, null, "a missing preview file is no media");
    assert.deepEqual(
      sparks.files.map((f) => f.path),
      ["Mat.mat", "Sparks 3.prefab"],
      "without a files list the folder's own files, no .meta or manifest",
    );
    assert.deepEqual(
      fx.shared.map((f) => [f.path, f.usedBy]),
      [
        ["Textures/Spark.png", 1],
        ["Shaders/Unused.shader", 0],
      ],
    );
    assert.deepEqual(
      fx.problems.map((p) => p.folder).sort(),
      ["Broken", "Escape"],
      "unreadable JSON and a path out of the folder are reported",
    );
  }),
);

test(
  "a missing library reads as empty; a new catalog makes its folder",
  withLibrary(async (root) => {
    const s = service(root);
    assert.deepEqual((await s.load()).catalogs, []);
    const after = await s.execute({
      type: "catalog.create",
      title: " Модели ",
    });
    assert.deepEqual(
      after.catalogs.map((c) => c.id),
      ["Модели"],
    );
    assert(fs.existsSync(path.join(root, "Модели", "_Shared")));
    assert.match(
      fs.readFileSync(path.join(root, "Модели", "instruction.md"), "utf8"),
      /^# Модели/,
    );
    await assert.rejects(
      s.execute({ type: "catalog.create", title: "модели" }),
      /уже есть/,
    );
    for (const bad of ["../x", "a/b", "_Shared", ".hidden", "CON", "x.", ""])
      await assert.rejects(
        s.execute({ type: "catalog.create", title: bad }),
        /Недопустимое имя/,
        bad,
      );
  }),
);

test(
  "tags and note are written into the manifest; the lab's fields stay",
  withLibrary(async (root) => {
    seed(root);
    const s = service(root);
    await s.load();
    const id = "Cartoon FX/Electric Explosion";
    const after = await s.execute({
      type: "item.update",
      catalogId: "FX",
      itemId: id,
      tags: ["огонь", "Огонь", "удар"],
      note: "для босса",
    });
    const item = after.catalogs[0].items.find((i) => i.id === id)!;
    assert.deepEqual(item.tags, ["огонь", "удар"]);
    assert.equal(item.note, "для босса");
    const file = path.join(
      root,
      "FX",
      "Cartoon FX",
      "Electric Explosion",
      "manifest.json",
    );
    const raw = JSON.parse(fs.readFileSync(file, "utf8"));
    assert.deepEqual(raw.labField, { keep: true });
    assert.equal(raw.files.length, 2);
    assert.deepEqual(
      fs.readdirSync(path.dirname(file)).filter((n) => n.endsWith(".tmp")),
      [],
      "no temporary file is left",
    );
    // An empty note removes the field.
    await s.execute({
      type: "item.update",
      catalogId: "FX",
      itemId: id,
      note: " ",
    });
    assert.equal(JSON.parse(fs.readFileSync(file, "utf8")).note, undefined);
    await assert.rejects(
      s.execute({
        type: "item.update",
        catalogId: "FX",
        itemId: "../../x",
        tags: [],
      }),
      /не найден/,
      "only items the library listed can be changed",
    );
    await assert.rejects(
      s.execute({
        type: "item.update",
        catalogId: "Broken",
        itemId: id,
        tags: [],
      }),
      /не найден/,
    );
  }),
);

test(
  "the instruction is read and replaced; folders are located by known ids",
  withLibrary(async (root) => {
    seed(root);
    const s = service(root);
    assert.match(await s.instruction("FX"), /Как переносить/);
    await s.execute({
      type: "instruction.save",
      catalogId: "FX",
      text: "# Новое",
    });
    assert.equal(await s.instruction("FX"), "# Новое");
    assert.equal(await s.locate(), root);
    assert.equal(
      await s.locate("FX", "Sparks/Sparks 3"),
      path.join(root, "FX", "Sparks", "Sparks 3"),
    );
    await assert.rejects(s.locate("..", undefined), /не найден/);
    await assert.rejects(s.locate("FX", "Sparks/../.."), /не найден/);
  }),
);

test("paths and names: nothing leaves the library", () => {
  assert.equal(safeRelative("a\\b/./c.png"), "a/b/c.png");
  for (const bad of ["../x", "a/../../x", "C:/x", "", "a/b:c", "/"])
    assert.equal(safeRelative(bad), null, bad);
  assert.equal(catalogFolder("  FX  "), "FX");
  assert.equal(catalogFolder("A/B"), null);
  assert.equal(fileKind("Mat/Glow.MAT"), "material");
  assert.equal(fileKind("Shaders/x.shadergraph"), "shader");
  assert.equal(fileKind("readme.txt"), "other");
  assert.deepEqual(normalizeTags([" a", "A", "", "b"]), ["a", "b"]);
});

test(
  "the preview protocol serves previews inside the library, with ranges",
  withLibrary(async (root) => {
    seed(root);
    const inside = libraryMediaFile(
      root,
      "/FX/Cartoon%20FX/Electric%20Explosion/preview.webm",
    );
    assert.equal(
      inside,
      path.join(root, "FX", "Cartoon FX", "Electric Explosion", "preview.webm"),
    );
    assert.equal(libraryMediaFile(root, "/FX/../../secret.png"), null);
    assert.equal(libraryMediaFile(root, "/FX/%2e%2e/%2e%2e/secret.png"), null);
    assert.equal(
      libraryMediaFile(root, "/FX/Sparks/Sparks%203/Sparks%203.prefab"),
      null,
      "assets are never served",
    );
    assert.equal(libraryMediaFile(root, "/FX/%E0%A4%A.png"), null);
    assert.deepEqual(byteRange("bytes=0-", 10), { start: 0, end: 9 });
    assert.deepEqual(byteRange("bytes=-4", 10), { start: 6, end: 9 });
    assert.deepEqual(byteRange("bytes=2-100", 10), { start: 2, end: 9 });
    assert.equal(byteRange("bytes=10-", 10), null);
    assert.equal(byteRange("items=0-1", 10), null);

    write(path.join(root, "FX", "v.webm"), "0123456789");
    const url = new URL("room://library/FX/v.webm");
    const full = await serveLibraryMedia(root, url, new Request(url));
    assert.equal(full.status, 200);
    assert.equal(full.headers.get("content-type"), "video/webm");
    assert.equal(await full.text(), "0123456789");
    const part = await serveLibraryMedia(
      root,
      url,
      new Request(url, { headers: { range: "bytes=2-5" } }),
    );
    assert.equal(part.status, 206);
    assert.equal(part.headers.get("content-range"), "bytes 2-5/10");
    assert.equal(await part.text(), "2345");
    const missing = new URL("room://library/FX/none.webm");
    assert.equal(
      (await serveLibraryMedia(root, missing, new Request(missing))).status,
      404,
    );
  }),
);

test("the grid filters by words, loop and pack, grouped by pack", () => {
  const item = (name: string, pack: string | undefined, loop?: boolean) => ({
    id: name,
    name,
    ...(pack ? { pack } : {}),
    ...(loop !== undefined ? { loop } : {}),
    tags: ["огонь"],
    note: "",
    preview: null,
    poster: null,
    variants: [],
    files: [],
    size: 0,
  });
  const items = [
    item("Fireball", "Fireballs", true),
    item("Burst", "Cartoon", false),
    item("Loose", undefined),
  ];
  const all = { query: "", filter: "all" as const, pack: "" };
  assert.deepEqual(
    groupByPack(items).map((g) => g.pack),
    ["Cartoon", "Fireballs", ""],
  );
  assert.deepEqual(
    visibleItems(items, { ...all, filter: "loop" }).map((i) => i.name),
    ["Fireball"],
  );
  assert.deepEqual(
    visibleItems(items, { ...all, filter: "once" }).map((i) => i.name),
    ["Burst"],
  );
  assert.deepEqual(
    visibleItems(items, { ...all, query: "ОГОНЬ fire" }).map((i) => i.name),
    ["Fireball"],
  );
  assert.deepEqual(
    visibleItems(items, { ...all, pack: "Cartoon" }).map((i) => i.name),
    ["Burst"],
  );
});

test(
  "a new item copies a folder with .meta, reads GUIDs and names its previews",
  withLibrary(async (root) => {
    seed(root);
    const source = path.join(path.dirname(root), "pack-source");
    write(path.join(source, "Glow Burst.prefab"), "prefab");
    write(
      path.join(source, "Glow Burst.prefab.meta"),
      "fileFormatVersion: 2\nguid: " + "b".repeat(32) + "\n",
    );
    write(path.join(source, "Materials", "Glow.mat"), "mat");
    write(
      path.join(source, "Materials", "Glow.mat.meta"),
      "guid: " + "c".repeat(32),
    );
    write(path.join(source, ".git", "HEAD"), "ignored");
    const gif = path.join(path.dirname(root), "burst.GIF");
    const still = path.join(path.dirname(root), "burst.png");
    write(gif, "gif");
    write(still, "png");
    const s = service(root);
    await s.load();
    const { snapshot, itemId } = await s.createItem({
      catalogId: "FX",
      name: "Glow Burst",
      pack: "My FX",
      pipeline: "URP",
      loop: false,
      tags: ["свет", "Свет", "удар"],
      assets: source,
      preview: gif,
      poster: still,
    });
    assert.equal(itemId, "My FX/Glow Burst");
    const item = snapshot.catalogs[0].items.find((i) => i.id === itemId)!;
    assert.equal(item.preview?.kind, "image");
    assert.equal(item.preview?.animated, true);
    assert.match(item.poster ?? "", /poster\.png$/);
    assert.deepEqual(item.tags, ["свет", "удар"]);
    assert.deepEqual(
      item.files.map((f) => [f.path, f.kind, f.guid]),
      [
        ["Glow Burst.prefab", "prefab", "b".repeat(32)],
        ["Materials/Glow.mat", "material", "c".repeat(32)],
      ],
    );
    const folder = path.join(root, "FX", "My FX", "Glow Burst");
    assert(fs.existsSync(path.join(folder, "Materials", "Glow.mat.meta")));
    assert(fs.existsSync(path.join(folder, "preview.gif")));
    assert(
      !fs.existsSync(path.join(folder, ".git")),
      "hidden folders stay out",
    );
    const raw = JSON.parse(
      fs.readFileSync(path.join(folder, "manifest.json"), "utf8"),
    );
    assert.equal(raw.prefab, "Glow Burst.prefab");
    assert.equal(raw.loop, false);

    await assert.rejects(
      s.createItem({ catalogId: "FX", name: "glow burst", pack: "My FX" }),
      /уже есть/,
    );
    await assert.rejects(
      s.createItem({
        catalogId: "FX",
        name: "From library",
        assets: path.join(root, "FX"),
      }),
      /не найдена/,
      "nothing is copied out of the library into itself",
    );
    await assert.rejects(
      s.createItem({ catalogId: "FX", name: "Up", assets: path.dirname(root) }),
      /не найдена/,
      "nor a folder that holds the library",
    );
    await assert.rejects(
      s.createItem({
        catalogId: "FX",
        name: "Bad",
        preview: source + "/x.txt",
      }),
      /Превью/,
    );
    await assert.rejects(
      s.createItem({ catalogId: "FX", name: "Rel", assets: "pack-source" }),
      /не найдена/,
      "relative paths are refused",
    );
    await assert.rejects(
      s.createItem({ catalogId: "FX", name: "../x" }),
      /имя ресурса/,
    );
    assert(
      !fs.existsSync(path.join(root, "FX", "Bad")),
      "a refused item leaves no folder",
    );
  }),
);

test(
  "a replaced preview takes its new name; fields change and clear",
  withLibrary(async (root) => {
    seed(root);
    const s = service(root);
    await s.load();
    const outside = path.dirname(root);
    write(path.join(outside, "a.gif"), "gif");
    const made = await s.createItem({
      catalogId: "FX",
      name: "Ring",
      preview: path.join(outside, "a.gif"),
    });
    const folder = path.join(root, "FX", "Ring");
    write(path.join(outside, "b.webm"), "webm");
    const after = await s.replaceMedia({
      catalogId: "FX",
      itemId: made.itemId,
      role: "preview",
      source: path.join(outside, "b.webm"),
    });
    const ring = after.catalogs[0].items.find((i) => i.id === "Ring")!;
    assert.equal(ring.preview?.kind, "video");
    assert(
      !fs.existsSync(path.join(folder, "preview.gif")),
      "the old preview goes",
    );
    await assert.rejects(
      s.replaceMedia({
        catalogId: "FX",
        itemId: "Ring",
        role: "poster",
        source: path.join(outside, "a.gif"),
      }),
      /Кадр/,
      "a poster is a still picture",
    );
    const edited = await s.execute({
      type: "item.update",
      catalogId: "FX",
      itemId: "Ring",
      name: "Ring of Fire",
      pipeline: "HDRP",
      duration: 1.5,
      loop: true,
      ui: true,
    });
    const item = edited.catalogs[0].items.find((i) => i.id === "Ring")!;
    assert.equal(item.name, "Ring of Fire");
    assert.deepEqual(
      [item.pipeline, item.duration, item.loop, item.ui],
      ["HDRP", 1.5, true, true],
    );
    const cleared = await s.execute({
      type: "item.update",
      catalogId: "FX",
      itemId: "Ring",
      pipeline: "",
      duration: null,
      loop: null,
      ui: false,
    });
    const raw = JSON.parse(
      fs.readFileSync(path.join(folder, "manifest.json"), "utf8"),
    );
    assert.deepEqual(
      [raw.pipeline, raw.duration, raw.loop, raw.ui],
      [undefined, undefined, undefined, undefined],
    );
    assert.equal(
      cleared.catalogs[0].items.find((i) => i.id === "Ring")!.name,
      "Ring of Fire",
    );
  }),
);
