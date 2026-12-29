#!/usr/bin/env bash
# Unpacks a .unitypackage into the lab by hand (it is a tar.gz of <guid>/asset, asset.meta, pathname),
# skipping "(legacy)" folders: their scripts do not compile in Unity 6 and batchmode aborts on any
# compile error, so Unity's own -importPackage cannot be used for those packs.
# Also writes the pack's file list to Recordings/lists/<name>.txt for make-job.mjs.
#
# usage (Git Bash, lab closed in the editor):
#   bash scripts/vfx-lab/packs/unpack.sh "Fireball Prefabs v1.3.1"          # looks in $PACKS (default S:/Unity/Packags/FX)
set -e
. "$(dirname "$0")/../lab.sh"
PACKS="${PACKS:-S:/Unity/Packags/FX}"
name="$1"; [ -n "$name" ] || { echo "usage: unpack.sh <package name without .unitypackage>"; exit 1; }
tmp="$LAB/Recordings/_unpack/$name"; lists="$LAB/Recordings/lists"
rm -rf "$tmp"; mkdir -p "$tmp" "$lists"
cat "$PACKS/$name.unitypackage" | tar -xzf - -C "$tmp"
: > "$lists/$name.txt"
n=0; skipped=0
for d in "$tmp"/*/; do
  [ -f "$d/pathname" ] || continue
  path=$(head -1 "$d/pathname" | tr -d '\r')
  echo "$path" >> "$lists/$name.txt"
  case "$path" in Assets/*) ;; *) skipped=$((skipped+1)); continue;; esac
  case "$path" in *"(legacy)"*) skipped=$((skipped+1)); continue;; esac
  if [ -f "$d/asset" ]; then mkdir -p "$LAB/$(dirname "$path")"; cp "$d/asset" "$LAB/$path"; n=$((n+1))
  else mkdir -p "$LAB/$path"; fi
  [ -f "$d/asset.meta" ] && cp "$d/asset.meta" "$LAB/$path.meta"
done
sort -o "$lists/$name.txt" "$lists/$name.txt"
rm -rf "$tmp"
echo "$name: $n files, $skipped skipped; list in Recordings/lists/$name.txt"
