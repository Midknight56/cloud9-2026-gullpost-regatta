# Runs the JetBrains Rider command line inspection on this Godot project with the Contest profile.
# Needs Rider 2026.3.1 unpacked at $env:LOCALAPPDATA\Cloud9Contest2026\tools\RD-2026.3.1.
param([string]$Area = '.')
$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$ide = Join-Path $env:LOCALAPPDATA 'Cloud9Contest2026\tools\RD-2026.3.1\bin\inspect.bat'
if (-not (Test-Path -LiteralPath $ide)) { throw "Rider inspect.bat not found: $ide" }
$work = Join-Path $env:LOCALAPPDATA 'Cloud9Contest2026\ide-work\RD'
New-Item -ItemType Directory -Force -Path $work | Out-Null
$path = $work.Replace('\', '/')
$vm = Join-Path $work 'headless.vmoptions'
@('-Xmx1750m', '-XX:ActiveProcessorCount=3', '-Djava.awt.headless=true', "-Didea.system.path=$path/system", "-Didea.config.path=$path/config", "-Didea.log.path=$path/log", "-Didea.plugins.path=$path/plugins") | Set-Content -Path $vm -Encoding ascii
$env:RIDER_VM_OPTIONS = $vm
$dest = Join-Path $work ("gullpost-regatta-" + (Get-Date -Format yyyyMMdd-HHmmss))
New-Item -ItemType Directory -Force -Path $dest | Out-Null
Push-Location -LiteralPath $repo
try {
  & $ide $repo "$repo/.idea/inspectionProfiles/Contest.xml" $dest -d "$repo/$Area" -v2 *> "$dest.run.log"
  $code = $LASTEXITCODE
  "inspect exit=$code results=$dest"
  Get-Content -LiteralPath "$dest.run.log" -Tail 6
  exit $code
} finally { Pop-Location }
