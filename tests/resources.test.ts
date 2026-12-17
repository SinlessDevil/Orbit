// Resources: the library is ordinary folders under data/library. A manifest
// is read tolerantly (a broken one is reported, not fatal; a BOM, null fields,
// an empty GUID or an unknown file kind do not hide the item), paths stay
// inside the library, tags and note edits keep the lab's own fields, a
// catalog name is one safe folder, and the preview protocol serves only
// previews. The library is read whole once: reads are shared, a change reads
// again only its item, and an item laid out since is found by a new read.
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
} from "../src/features/resources/domain/manifest";
import { safeRelative } from "../src/features/resources/domain/manifestSchema";
import type { LibraryStore } from "../src/features/resources/application/ports";
import { resourcesAgentTools } from "../src/features/resources/infrastructure/agentTools";
import {
  gridColumns,
  gridLayout,
  rowsInView,
} from "../src/features/resources/presentation/gridLayout";
import {
  groupByPack,
  visibleItems,
  withTag,
} from "../src/features/resources/presentation/resourceSelectors";
import { agentRequest } from "../src/features/resources/presentation/agentRequest";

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
    assert.match(
      electric.preview?.url ?? "",
      /^room:\/\/library\/FX\/Cartoon%20FX\/Electric%20Explosion\/preview\.webm\?v=[0-9a-z]+-[0-9a-z]+$/,
      "the URL is marked with the file's size and last change",
    );
    assert.match(electric.poster ?? "", /poster\.png\?v=/);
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
    assert.match(item.poster ?? "", /poster\.png\?v=/);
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

test(
  "a BOM, null fields, an empty GUID, an unknown kind or shader source do not hide an item",
  withLibrary(async (root) => {
    const fx = path.join(root, "FX");
    const bom = "﻿";
    write(
      path.join(fx, "catalog.json"),
      bom + JSON.stringify({ title: "Эффекты" }),
    );
    const folder = path.join(fx, "Lab", "Loose");
    const file = path.join(folder, "manifest.json");
    write(
      file,
      bom +
        JSON.stringify({
          format: 1,
          name: "Loose",
          pack: "Lab",
          packVersion: null,
          pipeline: null,
          duration: null,
          loop: null,
          tags: null,
          note: null,
          poster: null,
          labField: null,
          variants: [{ name: "Mobile", prefab: null, preview: null }],
          files: [
            { path: "Loose.prefab", kind: "Prefab", guid: "", size: null },
            { path: "Loose.anim", kind: "animation", guid: " " },
            { path: "Spark.png", kind: null, shared: null, guid: null },
          ],
          shaders: [
            { name: "Mobile/Particles/Additive", source: "builtin" },
            {
              name: "FX/Glow",
              source: "File",
              path: "Glow.shader",
              shared: null,
            },
            { name: "Odd", source: "somewhere" },
          ],
        }),
    );
    write(path.join(folder, "Loose.prefab"), "prefab");
    const s = service(root);
    const fxCatalog = (await s.load()).catalogs[0];
    assert.equal(fxCatalog.title, "Эффекты", "catalog.json with a BOM is read");
    assert.deepEqual(fxCatalog.problems, []);
    const item = fxCatalog.items[0];
    assert.equal(item.id, "Lab/Loose");
    assert.deepEqual(
      [item.pipeline, item.duration, item.loop, item.tags, item.note],
      [undefined, undefined, undefined, [], ""],
    );
    assert.deepEqual(
      item.variants.map((v) => [v.name, v.prefab, v.preview]),
      [["Mobile", undefined, null]],
    );
    assert.deepEqual(
      item.files.map((f) => [f.path, f.kind, f.guid, f.shared]),
      [
        ["Loose.prefab", "prefab", undefined, false],
        ["Loose.anim", "other", undefined, false],
        ["Spark.png", "texture", undefined, false],
      ],
    );
    assert.deepEqual(
      item.shaders,
      [
        { name: "Mobile/Particles/Additive", source: "builtin" },
        { name: "FX/Glow", source: "file", path: "Glow.shader" },
        { name: "Odd" },
      ],
      "shaders are read; an unknown source is no source",
    );
    // Changing the item keeps what the file says; Orbit writes no BOM.
    await s.execute({
      type: "item.update",
      catalogId: "FX",
      itemId: "Lab/Loose",
      tags: ["лаб"],
    });
    const text = fs.readFileSync(file, "utf8");
    assert.notEqual(text.charCodeAt(0), 0xfeff);
    const raw = JSON.parse(text);
    assert.deepEqual(raw.tags, ["лаб"]);
    assert.equal(raw.labField, null);
    assert.equal(raw.files[1].kind, "animation", "the lab's own kind stays");
    // A required field is still required.
    write(file, bom + JSON.stringify({ name: null }));
    const broken = (await s.load()).catalogs[0];
    assert.deepEqual(
      broken.problems.map((p) => p.folder),
      ["Lab/Loose"],
    );
  }),
);

/** A store that counts whole reads and single-item reads. */
function counted(root: string) {
  const store = createLibraryStore(root);
  const calls = { read: 0, readItem: 0, readCatalog: 0 };
  const wrapped: LibraryStore = {
    ...store,
    read: () => (calls.read++, store.read()),
    readItem: (c, i) => (calls.readItem++, store.readItem(c, i)),
    readCatalog: (c) => (calls.readCatalog++, store.readCatalog(c)),
  };
  return { s: new ResourcesService(wrapped, () => "ru"), calls };
}

test(
  "reads are shared; a change reads again only its item",
  withLibrary(async (root) => {
    seed(root);
    const { s, calls } = counted(root);
    const [a, b] = await Promise.all([s.load(), s.load()]);
    assert.equal(calls.read, 1, "two callers share one read");
    assert.equal(a, b);
    assert.equal(await s.snapshot(), a, "the kept snapshot needs no read");
    assert.equal(calls.read, 1);

    const id = "Cartoon FX/Electric Explosion";
    const updated = await s.execute({
      type: "item.update",
      catalogId: "FX",
      itemId: id,
      tags: ["огонь"],
    });
    assert.equal(calls.read, 1, "a change reads no whole library");
    assert.equal(calls.readItem, 1);
    const fx = updated.catalogs[0];
    assert.deepEqual(fx.items.find((i) => i.id === id)!.tags, ["огонь"]);
    assert.notEqual(fx, a.catalogs[0], "the earlier snapshot is not changed");
    assert.deepEqual(a.catalogs[0].items.find((i) => i.id === id)!.tags, [
      "электричество",
      "Взрыв",
    ]);
    assert.deepEqual(
      fx.items.map((i) => i.id),
      a.catalogs[0].items.map((i) => i.id),
    );
    assert.deepEqual(fx.shared, a.catalogs[0].shared, "shared uses follow");
    assert.equal(await s.snapshot(), updated);

    await s.execute({
      type: "instruction.save",
      catalogId: "FX",
      text: "# Новое",
    });
    const outside = path.dirname(root);
    write(path.join(outside, "a.gif"), "gif");
    await s.createItem({
      catalogId: "FX",
      name: "Ring",
      preview: path.join(outside, "a.gif"),
    });
    assert.equal(calls.read, 1);
    await s.execute({ type: "catalog.create", title: "Модели" });
    assert.equal(calls.readCatalog, 1, "a new catalog is read alone");

    // A read asked for after a change waits for it and reads anew.
    const change = s.execute({
      type: "item.update",
      catalogId: "FX",
      itemId: id,
      note: "после",
    });
    const fresh = await s.load();
    await change;
    assert.equal(
      fresh.catalogs.find((c) => c.id === "FX")!.items.find((i) => i.id === id)!
        .note,
      "после",
    );
  }),
);

test(
  "an item laid out after the last read is found, changed and read again",
  withLibrary(async (root) => {
    seed(root);
    const { s, calls } = counted(root);
    await s.load();
    const folder = path.join(root, "FX", "Lab", "Late");
    write(
      path.join(folder, "manifest.json"),
      JSON.stringify({ name: "Late", pack: "Lab" }),
    );
    write(path.join(folder, "poster.png"), "p");
    const after = await s.execute({
      type: "item.update",
      catalogId: "FX",
      itemId: "Lab/Late",
      tags: ["новый"],
    });
    assert.equal(calls.read, 2, "one more read finds it");
    assert.deepEqual(
      after.catalogs[0].items.find((i) => i.id === "Lab/Late")!.tags,
      ["новый"],
    );
    await assert.rejects(
      s.execute({
        type: "item.update",
        catalogId: "FX",
        itemId: "Lab/Missing",
        tags: [],
      }),
      /не найден/,
    );
    // An agent reads the item as it is on disk now.
    write(
      path.join(folder, "manifest.json"),
      JSON.stringify({ name: "Late 2", pack: "Lab", poster: "poster.png" }),
    );
    const got = await s.read("FX", "Lab/Late");
    assert.equal(got.item.name, "Late 2");
    assert.match(got.item.poster ?? "", /poster\.png\?v=/);
    assert.equal(got.folder, folder);
    assert.match(got.instruction, /Как переносить/);
    assert.equal(
      (await s.snapshot()).catalogs[0].items.find((i) => i.id === "Lab/Late")!
        .name,
      "Late 2",
    );
    // A folder that is no longer an item leaves the snapshot.
    fs.rmSync(folder, { recursive: true });
    await assert.rejects(s.read("FX", "Lab/Late"), /не найден/);
    assert(
      !(await s.snapshot()).catalogs[0].items.some((i) => i.id === "Lab/Late"),
    );
  }),
);

test(
  "a new item is refused inside another item's folder",
  withLibrary(async (root) => {
    seed(root);
    const s = service(root);
    await s.load();
    await s.createItem({ catalogId: "FX", name: "Ring" });
    await assert.rejects(
      s.createItem({ catalogId: "FX", name: "Inner", pack: "Ring" }),
      /внутрь другого ресурса/,
    );
    // "Escape" holds a manifest.json the library could not read.
    await assert.rejects(
      s.createItem({ catalogId: "FX", name: "Inner", pack: "Escape" }),
      /внутрь другого ресурса/,
    );
    assert(!fs.existsSync(path.join(root, "FX", "Ring", "Inner")));
    assert(!fs.existsSync(path.join(root, "FX", "Escape", "Inner")));
    // The store refuses it too, whatever the snapshot knows.
    await assert.rejects(
      createLibraryStore(root).createItem(
        "FX",
        "Sparks/Sparks 3/Inner",
        { media: [] },
        () => "{}",
      ),
      /внутрь другого ресурса/,
    );
    assert(
      !fs.existsSync(path.join(root, "FX", "Sparks", "Sparks 3", "Inner")),
    );
    write(path.join(root, "FX", "Late", "manifest.json"), '{"name":"Late"}');
    await assert.rejects(
      createLibraryStore(root).createItem(
        "FX",
        "Late/Inner",
        { media: [] },
        () => '{"name":"Inner"}',
      ),
      /внутрь другого ресурса/,
    );
    assert(!fs.existsSync(path.join(root, "FX", "Late", "Inner")));
  }),
);

test(
  "a replaced preview gets a new URL; the protocol ignores the mark",
  withLibrary(async (root) => {
    seed(root);
    const s = service(root);
    await s.load();
    const outside = path.dirname(root);
    write(path.join(outside, "a.gif"), "gif");
    write(path.join(outside, "b.gif"), "another gif");
    const made = await s.createItem({
      catalogId: "FX",
      name: "Ring",
      preview: path.join(outside, "a.gif"),
    });
    const urlOf = (snapshot: typeof made.snapshot) =>
      snapshot.catalogs[0].items.find((i) => i.id === "Ring")!.preview!.url;
    const before = urlOf(made.snapshot);
    const after = urlOf(
      await s.replaceMedia({
        catalogId: "FX",
        itemId: "Ring",
        role: "preview",
        source: path.join(outside, "b.gif"),
      }),
    );
    assert.match(after, /\/Ring\/preview\.gif\?v=/, "the same file name");
    assert.notEqual(after, before, "but a URL the page has not cached");
    const url = new URL(after);
    assert.equal(
      libraryMediaFile(root, url.pathname),
      path.join(root, "FX", "Ring", "preview.gif"),
    );
    assert.equal(
      libraryMediaFile(root, "/FX/Ring/preview.gif?v=1-2"),
      path.join(root, "FX", "Ring", "preview.gif"),
      "a query given with the path is not part of the file",
    );
    const served = await serveLibraryMedia(root, url, new Request(url));
    assert.equal(served.status, 200);
    assert.equal(await served.text(), "another gif");
  }),
);

test(
  "resources_list counts every match and says when it cuts the list",
  withLibrary(async (root) => {
    seed(root);
    const s = service(root);
    const [list, get] = resourcesAgentTools(() => s);
    const all = (await list.run({})) as {
      total: number;
      items: { id: string }[];
      truncated: boolean;
    };
    assert.equal(all.total, 2);
    assert.equal(all.truncated, false);
    const one = (await list.run({ limit: 1 })) as typeof all;
    assert.deepEqual(
      [one.total, one.items.length, one.truncated],
      [2, 1, true],
    );
    const got = (await get.run({
      catalogId: "FX",
      itemId: "Sparks/Sparks 3",
    })) as { folder: string; sharedFolder: string; item: { name: string } };
    assert.equal(got.item.name, "Sparks 3");
    assert.equal(got.folder, path.join(root, "FX", "Sparks", "Sparks 3"));
    assert.equal(got.sharedFolder, path.join(root, "FX", "_Shared"));
  }),
);

test("the copied request is a whole instruction: folders, shared files, rules, shaders", () => {
  const item = {
    id: "Pack/Fire Burst",
    name: "Fire Burst",
    prefab: "Prefabs/Fire Burst.prefab",
    pipeline: "Built-in + URP",
    tags: [],
    note: "Нужна земля с коллайдером.",
    preview: null,
    poster: null,
    variants: [
      {
        name: "Red",
        prefab: "Prefabs/Fire Burst.prefab",
        preview: null,
        poster: null,
      },
      {
        name: "Blue",
        prefab: "Prefabs/Fire Burst Blue.prefab",
        preview: null,
        poster: null,
      },
    ],
    shaders: [
      { name: "Mobile/Particles/Additive", source: "builtin" as const },
      {
        name: "FX/Glow",
        source: "file" as const,
        path: "Pack/Glow.shader",
        shared: true,
      },
    ],
    size: 0,
    fileCount: 2,
    sharedFileCount: 2,
  };
  const files = [
    {
      path: "Prefabs/Fire Burst.prefab",
      kind: "prefab" as const,
      shared: false,
    },
    { path: "Pack/Textures/Glow.png", kind: "texture" as const, shared: true },
    { path: "Pack/Glow.shader", kind: "shader" as const, shared: true },
  ];
  const t = (m: string, v?: Record<string, string>) =>
    m.replace(/\{(\w+)\}/g, (_, k: string) => v?.[k] ?? "");
  const vfx = { id: "VFX", title: "VFX", hasInstruction: true };
  const text = agentRequest(
    { item, files, catalog: vfx, libraryPath: "A:\\Data\\library\\" },
    t,
  );
  assert.match(
    text,
    /A:\\Data\\library\\VFX\\Pack\\Fire Burst вместе с \.meta в <папка эффектов>\/Fire Burst\//,
  );
  assert.match(text, /A:\\Data\\library\\VFX\\_Shared скопируй/);
  assert.match(
    text,
    /\n   - Pack\/Textures\/Glow\.png\n   - Pack\/Glow\.shader\n/,
  );
  assert.match(text, /\n3\. Перед копированием/);
  assert.match(text, /Built-in \+ URP/);
  assert.match(
    text,
    /Mobile\/Particles\/Additive — встроенные.*FX\/Glow — файлами ресурса/,
  );
  assert.match(text, /Варианты .*: Red, Blue\./);
  assert.match(text, /Заметка ресурса: Нужна земля/);
  assert.match(text, /VFX\\instruction\.md/);
  assert.doesNotMatch(text, /скрипты/i);
  // No shared files, no shaders list, another system's separators.
  const plain = agentRequest(
    {
      item: { ...item, shaders: undefined, note: "", variants: [] },
      files: [files[0], { path: "Move.cs", kind: "script", shared: false }],
      catalog: { ...vfx, hasInstruction: false },
      libraryPath: "/Users/me/data/library",
    },
    t,
  );
  assert.match(plain, /\/Users\/me\/data\/library\/VFX\/Pack\/Fire Burst /);
  assert.doesNotMatch(plain, /_Shared|Шейдеры|instruction\.md|Заметка/);
  assert.match(plain, /\n2\. Перед копированием/);
  assert.match(plain, /Есть скрипты/);
});

test("a tag added in the card is trimmed and not repeated in any case", () => {
  assert.deepEqual(withTag(["огонь"], " Искры "), ["огонь", "Искры"]);
  assert.deepEqual(withTag(["огонь"], "ОГОНЬ"), ["огонь"]);
  assert.deepEqual(withTag(["огонь"], "  "), ["огонь"]);
});

test(
  "an item whose manifest lists its files is read without walking its folder; a missing preview is not shown",
  withLibrary(async (root) => {
    const item = path.join(root, "FX", "Pack", "Listed");
    write(
      path.join(item, "manifest.json"),
      JSON.stringify({
        name: "Listed",
        preview: "preview.gif",
        poster: "poster.png",
        variants: [{ name: "Blue", preview: "variants/blue.gif" }],
        files: [
          { path: "Listed.prefab", size: 1000 },
          { path: "Textures/Spark.png", shared: true, size: 5 },
        ],
      }),
    );
    write(path.join(item, "preview.gif"), "gif");
    write(path.join(item, "Listed.prefab"), "x");
    // A file the manifest does not list is not counted.
    write(path.join(item, "Extra", "big.bin"), "x".repeat(5000));
    const snap = await service(root).load();
    const got = snap.catalogs[0].items[0];
    assert.ok(got.preview?.url.includes("preview.gif"));
    assert.equal(got.poster, null, "no poster.png on disk");
    assert.equal(got.variants[0].preview, null, "no variant preview on disk");
    assert.equal(got.size, 1000 + 3, "listed own files and present media");
    assert.equal(got.files.length, 2);
  }),
);

test(
  "an item without a file list is walked as before",
  withLibrary(async (root) => {
    const item = path.join(root, "FX", "Walked");
    write(
      path.join(item, "manifest.json"),
      JSON.stringify({ name: "Walked", poster: "poster.png" }),
    );
    write(path.join(item, "poster.png"), "png");
    write(path.join(item, "Fx.prefab"), "prefab");
    const got = (await service(root).load()).catalogs[0].items[0];
    assert.ok(got.poster);
    assert.deepEqual(
      got.files.map((f) => f.path),
      ["Fx.prefab"],
    );
  }),
);

test("the grid lays out pack headings and rows and finds the rows on screen", () => {
  const items = (n: number, pack: string) =>
    Array.from(
      { length: n },
      (_, i) => ({ id: pack + i, name: String(i), pack }) as never,
    );
  const groups = [
    { pack: "A", items: items(5, "A") },
    { pack: "B", items: items(2, "B") },
  ];
  // 2 columns of (412 - 12) / 2 = 200 px: tiles 200 + 50 caption high.
  const m = { width: 412, minTile: 190, gap: 12, head: 40, meta: 50 };
  assert.equal(gridColumns(412, 190, 12), 2);
  assert.equal(gridColumns(100, 190, 12), 1);
  const layout = gridLayout(groups, m);
  assert.equal(layout.columns, 2);
  assert.equal(layout.tileHeight, 250);
  assert.deepEqual(
    layout.rows.map((r) => (r.kind === "head" ? "h" + r.pack : r.items.length)),
    ["hA", 2, 2, 1, "hB", 2],
  );
  assert.deepEqual(
    layout.rows.map((r) => r.top),
    [0, 40, 302, 564, 826, 866],
  );
  assert.equal(layout.height, 866 + 250 + 12);
  assert.deepEqual(rowsInView(layout.rows, 0, 100), [0, 1]);
  assert.deepEqual(rowsInView(layout.rows, 600, 900), [3, 5]);
  assert.deepEqual(rowsInView(layout.rows, -500, -100), [0, -1]);
  assert.deepEqual(rowsInView([], 0, 100), [0, -1]);
  // Thousands of items keep the search cheap: the band holds a few rows.
  const big = gridLayout([{ pack: "P", items: items(5000, "P") }], m);
  const [first, last] = rowsInView(big.rows, 100000, 101000);
  assert.ok(last - first <= 6 && first > 0);
});
