#!/usr/bin/env bash
# Records every prefab of the job make-job.mjs wrote and lays the items out in Orbit's library.
# Takes ~20 min for ~1000 prefabs; items already in the library are skipped.
# usage (Git Bash, the lab closed in the Unity editor):  bash scripts/vfx-lab/packs/run-job.sh
. "$(dirname "$0")/../lab.sh"
require_closed_lab
mkdir -p "$LAB/Recordings/_job"
"$UNITY" -batchmode -quit -projectPath "$LAB" -executeMethod Lab.LabJobCommand.Run \
  -labJob "$LAB/Recordings/vfx-job.json" -logFile "$LAB/Recordings/_job/unity.log"
code=$?
grep -E "error CS|Aborting" "$LAB/Recordings/_job/unity.log" | sort -u | head
tail -1 "$LAB/Recordings/_job/report.txt"
exit $code
