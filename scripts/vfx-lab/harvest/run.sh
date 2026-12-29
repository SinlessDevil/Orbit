#!/usr/bin/env bash
# Runs one job of stage.py in the lab: run.sh packs|projects|old|legacy [plan|record]
. "$(dirname "$0")/../lab.sh"
kind="$1"; mode="${2:-plan}"
job="$LAB/Recordings/vfx-job-harvest-$kind.json"; work="$LAB/Recordings/_job_harvest_$kind"; log="$work/$mode.log"
[ -f "$job" ] || { echo "no such job: $job"; exit 1; }
require_closed_lab
mkdir -p "$work"
[ "$mode" = plan ] && flag=true || flag=false
sed -i "s/\"planOnly\": [a-z]*/\"planOnly\": $flag/" "$job"
"$UNITY" -batchmode -quit -projectPath "$LAB" -executeMethod Lab.LabJobCommand.Run -labJob "$job" -logFile "$log"
code=$?
grep -aE "error CS|Aborting" "$log" | sort -u | head -40
echo "exit $code"; tail -n 1 "$work/report.txt"
exit $code
