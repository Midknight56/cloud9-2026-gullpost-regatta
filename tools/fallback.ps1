# Omit one atlas by default. -Bare removes every optional art plate.
# Neither case renames source files or regenerates the reviewed archive.
param([switch]$Bare)
$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$target = Join-Path $repo $(if ($Bare) {'dist/bare-0.3.0'} else {'dist/fallback-0.3.0'})
if (Test-Path -LiteralPath $target) {
    throw "Existing fallback comparison at $target. Preserve it before preparing a new one."
}
New-Item -ItemType Directory -Path $target | Out-Null
foreach ($file in @('project.godot','export_presets.cfg','LICENSE','THIRD-PARTY-NOTICES.md',
                   'tools/package.ps1','tools/gl-pool.cjs','tests/gl-pool.cjs',
                   'tests/package_check.py','tests/controls.gd','tests/run.gd')) {
    $destination = Join-Path $target $file
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $destination) | Out-Null
    Copy-Item -LiteralPath (Join-Path $repo $file) -Destination $destination
}
foreach ($folder in @('art','audio','sim','ui','booth')) {
    $destination = Join-Path $target $folder
    New-Item -ItemType Directory -Path $destination | Out-Null
    Get-ChildItem -LiteralPath (Join-Path $repo $folder) -File |
        Where-Object { $_.Name -notlike 'landmarks.svg*' -and
            -not ($Bare -and $folder -eq 'art' -and $_.Name -like '*.svg*') } |
        Copy-Item -Destination $destination
}
if (Test-Path -LiteralPath (Join-Path $target 'art/landmarks.svg')) { throw 'Unexpected atlas' }
Push-Location $target
$previous = $env:GULLPOST_NO_ATLAS
$previousBare = $env:GULLPOST_BARE
$profilePath = $env:APPDATA
try {
    $env:GULLPOST_NO_ATLAS = '1'
    $env:GULLPOST_BARE = if ($Bare) {'1'} else {$null}
    $env:APPDATA = (New-Item -ItemType Directory -Force -Path (Join-Path $target 'dist/local')).FullName
    New-Item -ItemType File -Force -Path (Join-Path $target 'dist/.gdignore') | Out-Null
    godot --headless --path . --import
    if ($LASTEXITCODE -ne 0) { throw 'Fallback import issue.' }
    foreach ($test in @('controls','run')) {
        godot --headless --path . --script "res://tests/$test.gd"
        if ($LASTEXITCODE -ne 0) { throw "Fallback suite issue in $test." }
    }
    $env:APPDATA = $profilePath
    & ./tools/package.ps1
} finally {
    $env:APPDATA = $profilePath
    $env:GULLPOST_NO_ATLAS = $previous
    $env:GULLPOST_BARE = $previousBare
    Pop-Location
}
