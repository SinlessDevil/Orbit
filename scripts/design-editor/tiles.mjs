// A zoom without holes. The canvas draws from cached tiles and, while the new
// zoom's tiles render, shows another level's tiles scaled in their place; an
// area no level covers shows the page color, which is the flash seen on a
// fast wheel zoom over a design with many images. Measured with a probe on a
// 137-image design: most holes followed an image preview decoding mid-zoom.
// These changes are only built for MyWorkspace, so they need no flag.
//  - A sharper image preview marks the tiles under the image stale instead of
//    deleting them: they keep standing in (a little blurrier) until their new
//    copies render, so the coarse page copy and the last complete level
//    survive the decodes a zoom sets off.
//  - Wheel zoom keeps rendering the quantized level between notches (the
//    120 ms "settling" spell) instead of exact levels each notch discards.
//  - A moving frame may spend a little more time on tiles.

export function applyTiles(ed) {
  ed.change("image previews keep the tiles as stand-ins");
  ed.edit("packages/core/src/canvas/renderer/skia.ts", [
    [
      "      for (const nodeId of this.images.fillUsers.get(hash) ?? []) this.redrawNode(nodeId, graph)\n",
      "      // MyWorkspace: the old tiles stand in until the sharper ones render.\n" +
        "      for (const nodeId of this.images.fillUsers.get(hash) ?? []) {\n" +
        "        this.invalidateNodePicture(nodeId)\n" +
        "        this.tiledScene.invalidateNode(nodeId, graph, true)\n" +
        "      }\n",
    ],
  ]);
  ed.edit("packages/core/src/canvas/renderer/tiles/controller.ts", [
    [
      "  invalidateNode(nodeId: string, graph?: SceneGraph): void {\n    this.content.invalidateNode(nodeId, graph)\n",
      "  /** MyWorkspace: `keepTiles` marks the tiles stale; they stand in until rendered again. */\n" +
        "  invalidateNode(nodeId: string, graph?: SceneGraph, keepTiles = false): void {\n" +
        "    this.content.invalidateNode(nodeId, graph, keepTiles)\n",
    ],
  ]);
  ed.edit("packages/core/src/canvas/renderer/tiles/content.ts", [
    [
      "  invalidateNode(nodeId: string, graph?: SceneGraph): void {\n",
      "  invalidateNode(nodeId: string, graph?: SceneGraph, keepTiles = false): void {\n",
    ],
    [
      "      layerOnly: drawn !== undefined\n    })\n",
      "      layerOnly: drawn !== undefined,\n      keepTiles\n    })\n",
    ],
  ]);
  ed.edit("packages/core/src/canvas/renderer/tiles/structure.ts", [
    [
      "  previousBounds: TileWorldBounds[]\n  layerOnly: boolean\n}\n",
      "  previousBounds: TileWorldBounds[]\n  layerOnly: boolean\n" +
        "  /** MyWorkspace: the tiles are marked stale rather than dropped (a sharper image preview). */\n" +
        "  keepTiles?: boolean\n}\n",
    ],
    [
      "function invalidateTiles(page: PageTiles, bounds: TileWorldBounds, contentGeneration: number) {\n" +
        "  page.tileCache.invalidateBounds(page.pageId, bounds, contentGeneration)\n" +
        "  for (const chunk of page.index.backdropsReaching(bounds)) {\n" +
        "    page.tileCache.invalidateBounds(page.pageId, chunk, contentGeneration)\n",
      "function invalidateTiles(\n" +
        "  page: PageTiles,\n" +
        "  bounds: TileWorldBounds,\n" +
        "  contentGeneration: number,\n" +
        "  keepTiles = false\n" +
        ") {\n" +
        "  page.tileCache.invalidateBounds(page.pageId, bounds, contentGeneration, keepTiles)\n" +
        "  for (const chunk of page.index.backdropsReaching(bounds)) {\n" +
        "    page.tileCache.invalidateBounds(page.pageId, chunk, contentGeneration, keepTiles)\n",
    ],
    [
      "    for (const bounds of [...before, ...after]) invalidateTiles(page, bounds, contentGeneration)\n",
      "    for (const bounds of [...before, ...after])\n" +
        "      invalidateTiles(page, bounds, contentGeneration, invalidation.keepTiles)\n",
    ],
  ]);
  ed.edit("packages/core/src/canvas/renderer/tiles/cache.ts", [
    [
      "  invalidateBounds(pageId: string, bounds: TileWorldBounds, contentGeneration: number): number {\n",
      "  /** MyWorkspace: with `keepTiles` the tiles under `bounds` stay, stale, as stand-ins. */\n" +
        "  invalidateBounds(\n" +
        "    pageId: string,\n" +
        "    bounds: TileWorldBounds,\n" +
        "    contentGeneration: number,\n" +
        "    keepTiles = false\n" +
        "  ): number {\n",
    ],
    [
      "      this.entries.delete(id)\n      invalidated++\n",
      "      if (keepTiles) entry.contentGeneration = contentGeneration - 1\n" +
        "      else this.entries.delete(id)\n" +
        "      invalidated++\n",
    ],
  ]);

  ed.change("wheel zoom renders the quantized level until it settles");
  ed.edit("packages/core/src/canvas/renderer/tiles/controller.ts", [
    [
      "    const zooming = renderer.navigationPhase === 'zoom' && level !== this.lastLevel\n",
      "    // MyWorkspace: a wheel zoom goes on through the settling spell between notches (the wheel\n" +
        "    // sets it before the frame that shows the notch), whose exact levels the next notch\n" +
        "    // discards; the exact level renders once the view is idle.\n" +
        "    const wheelPhase =\n" +
        "      renderer.navigationPhase === 'zoom' || renderer.navigationPhase === 'settling'\n" +
        "    if (!wheelPhase) this.wheelZooming = false\n" +
        "    else if (this.lastLevel !== null && level !== this.lastLevel) this.wheelZooming = true\n" +
        "    const zooming = this.wheelZooming\n",
    ],
    [
      "  private navigationActive = false\n",
      "  private navigationActive = false\n" +
        "  /** MyWorkspace: a zoom is under way, settling spells between wheel notches included. */\n" +
        "  private wheelZooming = false\n",
    ],
  ]);

  ed.change("moving frames render more tiles");
  ed.edit("packages/core/src/canvas/renderer/tiles/controller.ts", [
    [
      "const NAVIGATION_TILE_BUDGET_MS = 2\n",
      "// MyWorkspace: 5 ms rather than 2, a desktop frame affords it and fewer areas wait for idle.\nconst NAVIGATION_TILE_BUDGET_MS = 5\n",
    ],
    [
      "const NAVIGATION_FIRST_TILE_LIMIT_MS = 4\n",
      "const NAVIGATION_FIRST_TILE_LIMIT_MS = 8\n",
    ],
  ]);
}

/** A design opened with many images asks for more previews in its first frames than the
 *  decoder takes at once (64); the rest were dropped, and the tiles that asked never asked
 *  again, so their images stayed empty until a zoom asked for another size. */
export function applyPreviewQueue(ed) {
  ed.change(
    "image previews over the decode limit wait instead of being dropped",
  );
  ed.edit("packages/core/src/canvas/images/previews.ts", [
    [
      "  private readonly pending = new Map<string, PreviewJob>()\n",
      "  private readonly pending = new Map<string, PreviewJob>()\n" +
        "  /** MyWorkspace: requests over MAX_PENDING, newest last, decoded as places free up. */\n" +
        "  private readonly deferred = new Map<string, { hash: string; edge: number }>()\n",
    ],
    [
      "    this.pending.clear()\n    this.queue = []\n",
      "    this.pending.clear()\n    this.deferred.clear()\n    this.queue = []\n",
    ],
    [
      "      this.queue.push(job)\n      this.drain()\n    }\n",
      "      this.queue.push(job)\n      this.drain()\n" +
        "    } else if (!this.entries.has(key) && !this.pending.has(key)) {\n" +
        "      this.deferred.delete(key)\n" +
        "      this.deferred.set(key, { hash, edge })\n" +
        "      if (this.deferred.size > MAX_DEFERRED) this.deferred.delete(this.deferred.keys().next().value!)\n" +
        "    }\n",
    ],
    [
      "        this.pending.delete(job.key)\n",
      "        this.pending.delete(job.key)\n        this.promoteDeferred()\n",
    ],
    [
      "  destroy() {\n",
      "  /** MyWorkspace: queues the newest waiting requests into the places decoding freed. */\n" +
        "  private promoteDeferred() {\n" +
        "    const graph = this.graph\n" +
        "    if (!graph) return\n" +
        "    const waiting = [...this.deferred]\n" +
        "    while (waiting.length > 0 && this.pending.size < MAX_PENDING) {\n" +
        "      const [key, { hash, edge }] = waiting.pop()!\n" +
        "      this.deferred.delete(key)\n" +
        "      const source = graph.images.get(hash)\n" +
        "      if (!source || this.entries.has(key) || this.pending.has(key)) continue\n" +
        "      const job = { key, hash, source, edge }\n" +
        "      this.pending.set(key, job)\n" +
        "      this.queue.push(job)\n" +
        "    }\n" +
        "  }\n\n" +
        "  destroy() {\n",
    ],
    [
      "const MAX_PENDING = 64\n",
      "const MAX_PENDING = 64\nconst MAX_DEFERRED = 2048\n",
    ],
  ]);
  ed.edit("packages/core/tests/canvas/images/previews.test.ts", [
    [
      "  expect(calls).toBe(64)\n  expect(cache.bytes).toBeLessThanOrEqual(10)\n",
      "  // MyWorkspace: the requests over the limit decode as places free up.\n" +
        "  expect(calls).toBeGreaterThan(64)\n" +
        "  const decoded = calls\n" +
        "  expect(cache.bytes).toBeLessThanOrEqual(10)\n",
    ],
    [
      "  cache.get(graph, '63', 128)\n  expect(calls).toBe(64)\n",
      "  cache.get(graph, '63', 128)\n  expect(calls).toBe(decoded)\n",
    ],
  ]);
}
