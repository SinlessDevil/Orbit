import { dialog, shell, type BrowserWindow } from "electron";
import fsp from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { ResourcesService } from "../application/service";
import { toView } from "../application/snapshot";
import type { PickKind } from "../contracts";

export type RegisterHandler = (
  channel: string,
  handler: (...args: unknown[]) => unknown,
) => void;

/** At most this many picked files wait for a command at once. */
const MAX_PICKED = 20;

/**
 * One channel per Resources operation; the service validates every input.
 * Files for a new item are chosen in main's dialog: the page receives a
 * token and the name, never a path it could make up.
 */
export function registerResourcesIpc(
  register: RegisterHandler,
  service: () => ResourcesService,
  window: () => BrowserWindow,
  t: (message: string) => string,
) {
  const picked = new Map<string, { path: string; kind: PickKind }>();
  const source = (token: unknown, kind: PickKind) => {
    if (token === undefined || token === null || token === "") return undefined;
    const entry = picked.get(z.string().uuid().parse(token));
    if (!entry || entry.kind !== kind)
      throw new Error(t("Файл не выбран. Выберите его ещё раз."));
    return entry.path;
  };

  // The window gets items without their file lists (resources:files).
  register("resources:load", async () => toView(await service().snapshot()));
  register("resources:refresh", async () => toView(await service().load()));
  register("resources:execute", async (command) =>
    toView(await service().execute(command)),
  );
  register("resources:files", (catalogId, itemId) =>
    service().files(catalogId, itemId),
  );
  register("resources:instruction", (catalogId) =>
    service().instruction(catalogId),
  );
  register("resources:reveal", async (catalogId, itemId) => {
    const folder = await service().locate(catalogId, itemId);
    // The library folder itself may not exist before the first catalog.
    await fsp.mkdir(folder, { recursive: true });
    const error = await shell.openPath(folder);
    if (error) throw new Error(error);
  });
  register("resources:pick", async (kindInput) => {
    const kind = z.enum(["assets", "preview", "poster"]).parse(kindInput);
    const result = await dialog.showOpenDialog(window(), {
      title: t(
        kind === "assets"
          ? "Папка с файлами ресурса"
          : kind === "preview"
            ? "Превью ресурса"
            : "Кадр для сетки",
      ),
      properties: [kind === "assets" ? "openDirectory" : "openFile"],
      filters:
        kind === "assets"
          ? []
          : [
              {
                name: t(kind === "preview" ? "Картинка или видео" : "Картинка"),
                extensions:
                  kind === "preview"
                    ? ["gif", "webm", "mp4", "png", "jpg", "jpeg", "webp"]
                    : ["png", "jpg", "jpeg", "webp"],
              },
            ],
    });
    const file = result.canceled ? undefined : result.filePaths[0];
    if (!file) return null;
    const token = randomUUID();
    picked.set(token, { path: file, kind });
    while (picked.size > MAX_PICKED)
      picked.delete(picked.keys().next().value as string);
    return { token, name: path.basename(file) };
  });
  register("resources:create-item", async (input) => {
    const fields = z.record(z.string(), z.unknown()).parse(input);
    const result = await service().createItem({
      ...fields,
      assets: source(fields.assets, "assets"),
      preview: source(fields.preview, "preview"),
      poster: source(fields.poster, "poster"),
    });
    for (const key of ["assets", "preview", "poster"])
      if (typeof fields[key] === "string") picked.delete(fields[key]);
    return { snapshot: toView(result.snapshot), itemId: result.itemId };
  });
  register(
    "resources:replace-media",
    async (catalogId, itemId, role, token) => {
      const kind = z.enum(["preview", "poster"]).parse(role);
      return toView(
        await service().replaceMedia({
          catalogId,
          itemId,
          role: kind,
          source: source(token, kind),
        }),
      );
    },
  );
}
