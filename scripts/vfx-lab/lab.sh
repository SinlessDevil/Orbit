# Paths of the Unity lab, sourced by the .sh scripts here. Override any of them in the environment:
#   VFX_LAB=D:/Unity/Lab UNITY=D:/Unity/6000.5.3f1/Editor/Unity.exe bash scripts/vfx-lab/harvest/run.sh packs plan
LAB="${VFX_LAB:-E:/Unity/Projects/SinlessDevil/Laboratory}"
UNITY="${UNITY:-E:/Unity/6000.5.3f1/Editor/Unity.exe}"

# Stops when the lab is open in the editor: batchmode cannot use it then. The lock file is no proof
# (it also stays after a run that stopped on a compile error), so look for the process itself.
require_closed_lab() {
  local open
  open=$(powershell -NoProfile -Command "@(Get-CimInstance Win32_Process -Filter \"Name='Unity.exe'\" | Where-Object CommandLine -match '$(basename "$LAB")').Count" | tr -d '\r')
  [ "$open" = 0 ] || { echo "The lab is open in Unity ($open processes): close it first."; exit 2; }
}
