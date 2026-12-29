---
name: workspace-resources
description: Find reusable assets in the user's Orbit app (formerly My Workspace) (Resources section, the library under data/library — Unity VFX first) through the my-workspace MCP tools and put a chosen one into a Unity project with all its materials, textures, meshes, shaders and scripts; change an item's tags and note; lay out new library items (folder + manifest.json + previews), one by one, a whole pack through the Unity lab, or everything the user's Unity projects have that the library lacks. Use when the user asks to "положи / интегрируй эффект в проект", "найди в библиотеке", "что у меня есть из партиклов", "добавь пак / вытащи эффекты из проекта в библиотеку", "собери эффекты из моих проектов", or pastes a request copied from an item's card.
---

# Resources in Orbit

The **library** is ordinary folders in the data folder: `data/library/<catalog>/…`. A **catalog** (FX, later Models, Sounds) is one folder; an **item** is any folder below it that holds a `manifest.json`. Orbit only reads these folders and shows them; it never copies them into its database or backups. The folders are the source of truth.

```
data/library/FX/
  catalog.json          { "title": "FX" }               (optional)
  instruction.md        how to use this catalog — READ IT before integrating
  _Shared/              files several items use, kept once (with .meta)
  Cartoon FX/Electric Explosion/
    manifest.json
    preview.webm | preview.gif     poster.png
    Electric Explosion.prefab (+ .meta)
    Materials/…  Textures/…  Meshes/… (+ .meta)
```

## 0. Before anything

1. `workspace_overview` shows `resources.path` and the catalogs. App not running → ask the user to open Orbit; access off → Settings → Agents (MCP). Without the MCP server read the folders directly: the library is `A:\MyWorkspace\data\library\` on the user's PC (the default data folder; a request copied from an item's card names the item folder, `_Shared` and `instruction.md`).
2. `resources_list { catalogId?, query?, limit? }` finds items (words must all appear in name, pack or tags); it reads the library folder anew, so items laid out since are included. It returns `{ total, items, truncated }`: when `truncated` is true only the first `limit` (default 300) are listed, so narrow the query or pass a larger limit (up to 2000). A request copied from the app names the item and the catalog.
3. `resources_get { catalogId, itemId }` reads the item as it is on disk now and gives it (files with `shared` and GUIDs), its absolute `folder`, the catalog's `sharedFolder` and `instruction`. Follow the instruction when it says something different from this guide.

## 1. Put an item into a Unity project

Ask which project if the user did not say (a folder with `Assets/` and `ProjectSettings/`). Then:

1. **Pipeline.** Read `Packages/manifest.json` of the project: `com.unity.render-pipelines.universal` = URP, `.high-definition` = HDRP, neither = Built-in. If the item's `pipeline` differs, tell the user before copying (materials would be pink) and copy only if they agree.
2. **Target.** `Assets/FX/` by default; if the project already keeps effects elsewhere (e.g. `Assets/ResourcesStatic/VFX/`) or the user names a folder, use that. Inside it keep the layout: own files in `<item name>/` with their relative paths, shared files in `_Shared/<path>`. (Other catalogs: `Assets/<catalog>/…` unless the instruction says otherwise.)
3. **Copy own files with their `.meta`** (the GUID lives there; without it every reference breaks). Do **not** copy `manifest.json`, the preview, poster or variant previews.
4. **Shared files, by GUID.** For each file with `shared: true`: if any `.meta` under the project's `Assets/` already has `guid: <its guid>`, skip it (it is already there, maybe from another effect). Otherwise copy it with its `.meta` to `<effects folder>/_Shared/<path>`. A file with no GUID in the manifest: read it from its `.meta` in `_Shared`. Copy only the shared files the manifest lists, **never the whole `_Shared` folder**: it holds files of every item of the catalog.
   **Shaders.** The manifest's `shaders` list says what the materials need, no need to open `.mat` files: `builtin` — part of Unity, nothing to copy; `file` — in the files list (`path`), copied with the item; `package` — from a package such as URP, the project needs it; `missing` — no shader, that material will be pink (tell the user). An item without the list (laid out by hand): read `m_Shader` in its `.mat` files.
5. **Never overwrite.** If a target path exists with a different GUID, stop for that file and report it. Two files with one GUID in a project break references.
6. **Scripts.** A `.cs` file the item needs (e.g. a projectile mover) is copied like any other; if the project already has a class with that name, report it instead of copying.
7. Unity imports the files when its window gets focus; nothing else to run. Report: the folder, how many files, which shared files were added or already present, anything skipped.

If the Unity project is open in an editor connected through a Unity MCP, you may ask it to refresh the asset database; otherwise do not touch the editor.

## 2. Changing an item

`resources_update { catalogId, itemId, name?, pack?, pipeline?, duration?, loop?, ui?, movesByScript?, tags?, note? }` changes those fields in the item's `manifest.json` (other fields stay; an empty text or null clears one; `tags` replaces them all). Tags in the interface language, short, lower case: `огонь`, `взрыв`, `удар`, `UI`.

## 3. Laying out new items (the lab)

Prefer `resources_add { catalogId, name, pack?, pipeline?, duration?, loop?, ui?, movesByScript?, tags?, note?, assets?, preview?, poster? }` with absolute paths: Orbit copies the content of the `assets` folder (with `.meta`, hidden folders skipped, at most 20 000 files / 4 GB) into `<catalog>/<pack>/<name>/`, the preview as `preview.<ext>` and the poster as `poster.<ext>`, and writes the manifest with every file's kind and GUID. The user can do the same with **New resource** in the app. Shared files (`_Shared`, `shared: true`) are still laid out by hand.

By hand, a new item is a folder with a `manifest.json` (UTF-8 JSON). Fields (all optional except `name`; `null` counts as not given):

| Field | Meaning |
| --- | --- |
| `format` | `1` |
| `name` | Shown title |
| `pack`, `packVersion`, `source` | Where it came from (Asset Store, a friend, a site) |
| `prefab` | The main prefab, relative to the folder |
| `pipeline` | `URP`, `Built-in`, `HDRP` |
| `duration` (s), `loop`, `movesByScript`, `ui` | How it plays; `movesByScript` = a script moves it, the preview stands still; `ui` = made for a Canvas |
| `tags`, `note` | Free |
| `preview`, `poster` | Relative paths: preview `.webm`/`.mp4`/`.gif`/`.png`, poster a still `.png`/`.jpg` for the grid |
| `variants` | `[{ "name", "prefab", "preview", "poster" }]` — colors or quality levels of one effect |
| `files` | `[{ "path", "guid", "kind", "shared", "size" }]` — own files relative to the folder, shared ones relative to `_Shared`; `kind`: prefab, material, texture, mesh, shader, script, other (any other kind reads as other); an empty `guid` counts as none |
| `shaders` | `[{ "name", "source", "path", "shared" }]` — one per shader the materials use; `source`: `builtin`, `file` (then `path`/`shared` as in `files`), `package`, `missing` (an unknown source reads as none). The lab writes it |

Paths never contain `..` or a drive; Orbit reports a folder whose manifest breaks a rule (the catalog shows "Folders not read") and skips it. A UTF-8 BOM is accepted. An item is never inside another item's folder (Orbit does not look for items below a `manifest.json`, and `resources_add` refuses it). Keep `.meta` files next to their assets. Items laid out while Orbit is open appear after **Refresh** in the Resources header (or the next `resources_list`). Unknown fields are kept when Orbit edits tags or the note.

## 4. Adding a whole pack or a project's effects (the lab)

For many effects at once (a `.unitypackage`, an Asset Store pack, or "take every particle effect out of project X"), use the user's Unity lab instead of laying items out one by one. The lab records the previews (GIF + poster, perspective camera over a floor grid), groups variants, finds each prefab's dependencies, puts files used by several items into `_Shared`, and writes the manifests.

- **Lab:** `E:\Unity\Projects\SinlessDevil\Laboratory` (Unity 6000.5.3f1, URP; the project and its assets are not in Git). All its code is in this repository: `scripts/vfx-lab`, read its `README.md` first. `Assets/Lab` of the lab is a link to `scripts/vfx-lab/unity`: edit the code there, never make a second copy. Jobs: `Recordings/*.json`; each job's report is `<work>/report.txt`.
- **Run:** `"E:/Unity/6000.5.3f1/Editor/Unity.exe" -batchmode -quit -projectPath <lab> -executeMethod Lab.LabJobCommand.Run -labJob <job.json> -logFile <log>`, in the background. The lab must be **closed in the Unity editor** (check for a `Unity.exe` whose command line names `Laboratory`; ask the user to close it, never kill it). Orbit may stay open: **Refresh** in Resources shows the new items.

Steps:

1. **Bring the assets into the lab.** From a `.unitypackage`: unpack it as a tar.gz archive (each entry folder holds `pathname`, `asset`, `asset.meta`) into the lab's `Assets/`, keeping the paths and `.meta`. Do not use `-importPackage`: batchmode aborts on any compile error. From a Unity project: copy the effect folders with their `.meta` and everything they reference.
2. **Leave out what does not compile or is not an effect:** demo scenes and scripts, editor tools, spawners. Scripts that prefabs reference and that compile stay (removing them leaves "Missing Script" on every prefab). Example: in the `Cartoon FX (legacy)` folders, `Spawn System/CFX_SpawnSystem.cs` fails in Unity 6.5 with CS0619 (`GetInstanceID` is obsolete), so `Spawn System`, `Demo` and `Editor` were left out.
3. **Write a job** (a new file, so earlier jobs stay as they are):
   ```json
   { "catalog": "A:/MyWorkspace/data/library/VFX", "work": "<lab>/Recordings/_job_<name>",
     "skipExisting": true, "planOnly": true,
     "packs": [{ "name": "Pack name as shown", "version": "1.0", "source": "",
                 "splitCamel": false, "variantWords": [], "renames": [],
                 "prefabs": ["Assets/…/Effect.prefab", "…"] }] }
   ```
   `prefabs` lists the effect prefabs (prefabs with no particle system are skipped and reported). Variants are grouped by a bracket suffix (`Hit (Blue)`), color/size/`Mobile` words, `variantWords`, and real Prefab Variants. `splitCamel` splits `ConfettiBlue` into words. `renames` holds `"from=>to"` text replacements used only for grouping: `"CFXM_=>CFX_Mobile_"` makes `CFXM_Hit` the Mobile variant of `CFX_Hit`, and `"+Text=> Text"` with `variantWords: ["text"]` makes `Slash+Text` a variant of `Slash`.
4. **Plan first.** Run with `planOnly: true`; the report lists every item and its variants (`PLAN Pack / Item: - | Blue | Mobile`). Fix grouping in the job, not in the lab code.
5. **Record.** Set `planOnly: false` and run again (about 1 s per prefab). A re-run skips items an earlier run laid out (manifest with `lab`) and never touches folders it did not make.
6. **Check** the report's last line (`DONE: N written, … failed`), then run `py scripts/vfx-lab/checks/check.py <catalog> "<pack>" …` (empty, black, pink, tiny and cropped posters), `holes.py` (see-through GIF frames) and `node scripts/vfx-lab/checks/validate.mjs` (manifests, missing files). The recorder already retries a faint clip closer up, lifted above the floor or on a light stage, so what is still empty usually has a cause in the prefab: the README lists them. Grey smoke can be reported as empty because it has the color of the grid: look at the poster before calling it broken. Tell the user to press Refresh in Resources.

## 5. Collecting effects from the user's Unity projects (the harvest)

When the user asks to go through one or many projects and add whatever the library lacks, reworked and nested effects included, use the scripts in `scripts/vfx-lab/harvest` (Python 3, `py` on Windows; `run.sh` in Git Bash). They only read the projects; everything new lands in the lab first. `scripts/vfx-lab/README.md` has the same steps with the settings. `packs.json` is the user's own list and is not in Git.

1. **Index:** `py index.py <index> A:/MyWorkspace/data/library/VFX <project> [<project> …] <lab>`. The library goes first and the lab must be in the list; `<index>` is an empty temporary folder. It takes minutes, so run it in the background.
2. **Select:** `py select_fx.py <index> packs.json <selection.json>` prints how many effects are new per pack and per project. In `packs.json`, `packs` names folders of a project that are whole packs, `samples` the plugin samples to ignore, `keep_scripts` the effect scripts that may stay. Add a pack the project brings before going on.
3. **Stage:** `py stage.py <index> packs.json <selection.json> <lab>` prints the plan; read it, then repeat with `--apply`. It never overwrites a file in the lab.
4. **Record:** `bash run.sh packs plan`, `bash run.sh projects plan`, look at the grouping, then the same two with `record`. The lab must be closed in Unity. A compile error stops the run and is printed: bring the missing helper script or take the offending one off.
5. **Check** as in section 4. For effects reported as "no visible particles", `revive.py` turns on objects, renderers and emission that a game script used to control, and looks for lost materials in the other indexed projects; then record again.
6. **Annotate:** `py annotate.py <lab> <catalog> --apply` writes into the notes which scripts were taken off, what was turned on and which materials were replaced (`fixed` in `Recordings/harvest/staged.json`).

What counts as new: an effect with a known GUID or the same particle settings is a copy and is left out. A pack prefab with changed settings is taken with a new GUID. Particles inside UI, characters, vehicles and scenes are cut out into prefabs of their own (`Nitro (PlayerCamaro)`), and settings changed on a nested prefab become a variant named after the place. A project's own effects go into the pack `Проект <name>`, with `source` holding the project folder. Game scripts are taken off, effect scripts of packs stay.

Report to the user how many cards were added, what was left out and why, and which previews are still empty or pink. To record a card again, move its folder out of the library first, compare the new posters with the old ones, and only then drop the old folder. When the user throws an effect out, move its card to the Recycle Bin, take its prefab out of the job and add its GUID to `dropped` in `packs.json`, so it never comes back.

## Don'ts

- Don't edit files in `data/library` other than through `resources_update`, unless you are the lab laying out items.
- Don't copy without `.meta`, don't overwrite project files, don't change the project's pipeline or settings.
- Don't put library files into git or Orbit backups.
