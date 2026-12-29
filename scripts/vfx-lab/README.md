# VFX lab

Tools that fill the Resources library of Orbit with Unity particle effects. For every effect prefab they record a GIF preview and a poster, find all files the prefab needs (materials, textures, meshes, shaders, scripts, each with its `.meta`), and lay everything out as cards in `data/library/VFX`.

The recording itself runs in Unity, in a separate project called **the lab** (default `E:/Unity/Projects/SinlessDevil/Laboratory`). The lab holds only the assets; all code lives here. Its folder `Assets/Lab` is a link (a directory junction) to [`unity/`](unity), so there is one copy of the code.

## What to use for what

| I want to…                                             | Use                                                                                                         |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| add a `.unitypackage` pack                             | [`packs/`](packs): `unpack.sh` → `make-job.mjs` → `run-job.sh`                                              |
| collect effects from my Unity projects                 | [`harvest/`](harvest): `index.py` → `select_fx.py` → `stage.py` → `run.sh` → `annotate.py`                  |
| record a card again                                    | move the card's folder out of the library, then `bash harvest/run.sh <job> record`; ready cards are skipped |
| find empty, black, pink or cropped previews            | `py checks/check.py <catalog> ["Pack name" …]`                                                              |
| find GIFs with see-through frames                      | `py checks/holes.py <catalog>`                                                                              |
| check manifests and that no file is missing            | `node checks/validate.mjs [catalog]`                                                                        |
| correct the pipeline labels without recording          | `LabRelabel` in Unity, then `py checks/relabel.py <labels.tsv> <catalog> --apply`                           |
| wake an effect a game script used to switch on         | `py harvest/revive.py <index> <lab> <names.txt> --apply`                                                    |
| look at one preview without touching the library       | menu **Lab → Record Selected** in Unity; the result is in the lab's `Recordings/<prefab>/`                  |
| change the look of all previews (size, camera, colors) | [`unity/Editor/LabSettings.cs`](unity/Editor/LabSettings.cs)                                                |

`<catalog>` is `A:/MyWorkspace/data/library/VFX`. After any recording press **Refresh** in Resources.

`LabRelabel` reads a list of prefab paths, one per line:

```bash
"$UNITY" -batchmode -quit -projectPath "$LAB" -executeMethod Lab.LabRelabel.Run -labList prefabs.txt -labOut labels.tsv
```

## Requirements

- Windows, Git Bash for the `.sh` files, Python 3 (`py`) with `numpy` and `Pillow` for `check.py`, Node (the packages of this repository).
- Unity 6000.5.3f1 with URP 17.5, and `ffmpeg` in `PATH` (or `LAB_FFMPEG`).
- The lab must be **closed in the Unity editor** while a job runs. The scripts check this and stop.

Paths are in [`lab.sh`](lab.sh); override them with the variables `VFX_LAB` and `UNITY`.

Two lists describe the user's own packs and projects. They are not in Git; copy them from the examples:

| File                 | Example                      | Holds                                                                                                                                        |
| -------------------- | ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `packs/list.json`    | `packs/list.example.json`    | the `.unitypackage` packs to record                                                                                                          |
| `harvest/packs.json` | `harvest/packs.example.json` | which project folders are whole packs, what to ignore, which scripts may stay, and `dropped`: effects the user threw out, never brought back |

### Connecting a lab project

In an empty Unity URP project, close Unity and link the code from PowerShell:

```powershell
New-Item -ItemType Junction -Path "<lab>\Assets\Lab" -Target "A:\MyWorkspace\scripts\vfx-lab\unity"
```

Unity warns that `Assets/Lab` is a symbolic link. That is expected: only one project uses this folder.

## Adding a pack

From the root of this repository, in Git Bash:

1. `bash scripts/vfx-lab/packs/unpack.sh "Pack name"` unpacks the `.unitypackage` into the lab. Packs are looked for in `PACKS` (default `S:/Unity/Packags/FX`); `(legacy)` folders are left out, their scripts do not compile in Unity 6.
2. Add a line for the pack to `packs/list.json`, then run `node scripts/vfx-lab/packs/make-job.mjs`.
3. To see how prefabs group into cards, set `"planOnly": true` in the lab's `Recordings/vfx-job.json`, do step 4, read `Recordings/_job/report.txt`, and set it back.
4. `bash scripts/vfx-lab/packs/run-job.sh` records. About 1 second per prefab.

If a pack's script does not compile, Unity stops and the error is printed: leave the script out or fix it in the lab.

## Collecting effects from projects

The projects are only read. `<index>` is any empty temporary folder. Run from `scripts/vfx-lab/harvest`:

1. **Index**, about 4 minutes for 60 projects. The library goes first, the lab must be in the list:
   `py index.py <index> <catalog> <project> [<project> …] <lab>`
2. **Select** what is new: `py select_fx.py <index> packs.json <selection.json>`
3. **Stage** into the lab; without `--apply` it only prints the plan:
   `py stage.py <index> packs.json <selection.json> <lab> --apply`
4. **Plan and record:** `bash run.sh packs plan`, then `bash run.sh packs record`; the same with `projects`.
5. **Check** with `checks/check.py` and `checks/holes.py`. Effects reported as "no visible particles" go through `revive.py`, then record again.
6. **Annotate:** `py annotate.py <lab> <catalog> --apply` writes into the notes what was taken off, turned on or replaced.

How effects are chosen:

- the same GUID or the same particle settings is a copy and is left out;
- a pack prefab with changed settings is taken with a new GUID;
- particles inside UI, characters, vehicles and scenes are cut out into `Assets/Projects/<project>/Extracted`;
- settings changed on a nested prefab become a Prefab Variant in `Assets/Projects/<project>/Reworked`;
- game scripts are taken off, effect scripts of packs stay (`keep_scripts`).

Everything added or repaired is listed in the lab's `Recordings/harvest/staged.json`.

## When a preview is empty or pink

When an effect covers less than 0.6 % of its best frame (`LabSettings.FaintShare`), `LabItemRecorder` shoots it in other ways and keeps what helps. The log has a line `[Lab] faint: …` with the share of every attempt.

| View               | Helps when                                                                            |
| ------------------ | ------------------------------------------------------------------------------------- |
| `PlainMesh`        | a mesh particle is modelled in other units                                            |
| `Seed`             | a one-sided coin spun with its back to the camera                                     |
| `Lift`             | snow and rain fall from their origin: the effect is hung above the floor              |
| `Fly`              | particles are emitted by distance                                                     |
| `ScreenSize`       | one big quad is held back by Max Particle Size                                        |
| `CloseUp`          | tiny particles in a wide volume; one or two fast particles are followed by the camera |
| `Lift` + `CloseUp` | petals and leaves need both                                                           |
| `Light`            | black smoke, flies, Multiply shaders: a light background                              |

If that is not enough, the prefab itself is the cause. What came up so far:

- **Pink, the material is gone.** Look for its GUID in the index of the other projects and in Git history (`git log --all -S<guid> -- "*.meta"`, then `git show <commit>:<path>`). In a pack it is often the material of a sibling variant.
- **Pink, the shader does not draw in URP** (Toony Colors Pro, Curved World, VertexLit). Replace it with URP Particles or Mobile.
- **Empty:** scale 0 on Z, alpha 0 set by a script, `Size by Speed` that shrinks to nothing, a quad turned away from the camera, `Mask Interaction` of a UI effect.
- **Empty for good:** the effect is a VFX Graph and its particle system only holds a light.

## What each file does

| File                                                                             | Responsibility                                                                                                |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `unity/Editor/LabJobCommand.cs`, `LabJob.cs`, `LabJobLog.cs`                     | A whole run: grouping, dependencies, shared files, recording, layout, report                                  |
| `unity/Editor/LabGrouping.cs`                                                    | Variants: a `(…)` suffix, color and size words, `Mobile`, `Variants` folders; a Prefab Variant joins its base |
| `unity/Editor/LabDependencies.cs`                                                | Every file a prefab needs, including neighbouring scripts, shader includes and Shader Graph references        |
| `unity/Editor/LabItemRecorder.cs`                                                | One prefab: scene, framing, GIF, poster, the other views                                                      |
| `unity/Editor/LabTimeline.cs`                                                    | Clip length, loop warm-up, bounds, close-up                                                                   |
| `unity/Editor/LabEffect.cs`                                                      | Simulates the particles by hand with a fixed seed, so every pass sees the same ones                           |
| `unity/Editor/LabStage.cs`, `LabFloorGrid.cs`, `LabFraming.cs`, `LabSettings.cs` | The scene, floor, camera and the look                                                                         |
| `unity/Editor/LabFrameGrabber.cs`, `LabEncoder.cs`                               | Rendering frames, how visible the effect is, ffmpeg                                                           |
| `unity/Editor/LabPipelineProbe.cs`, `LabPipelineSwitch.cs`, `LabRelabel.cs`      | Which pipeline draws a material; recording in that one; recomputing labels                                    |
| `unity/Editor/LabTraits.cs`, `LabTags.cs`, `LabShaders.cs`                       | Facts for the card: moves by script, UI, collisions, tags, shaders                                            |
| `unity/Editor/LabLibraryWriter.cs`, `LabJson.cs`                                 | The card folder, `_Shared`, `manifest.json`; touches only folders the lab made                                |
| `unity/Editor/LabRecordCommand.cs`, `LabSetup.cs`                                | The menu command; first-time setup of the pipeline asset                                                      |
| `harvest/fxyaml.py`, `select_names.py`                                           | Reading Unity YAML and comparing effects; short project names                                                 |
