$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$godot = (Get-Command -Name 'Godot_v4.7.2-stable_win64_console.exe' -ErrorAction Stop).Source
$parent = Join-Path $root 'tests\Godot'
$work = Join-Path $parent ('pixels-' + [guid]::NewGuid().ToString('N'))
$timer = [System.Diagnostics.Stopwatch]::StartNew()
New-Item -ItemType Directory -Path $work | Out-Null
try {
    node (Join-Path $root 'tests\render-pixels.cjs') $godot $work
    if ($LASTEXITCODE -ne 0) { throw "Pixel suites failed with exit code $LASTEXITCODE." }
    Write-Host ("Pixel suites completed in {0:N1}s." -f $timer.Elapsed.TotalSeconds)
    if ($timer.Elapsed.TotalSeconds -ge 60) { throw "Pixel suites took 60 seconds or longer." }
} finally {
    $target = (Resolve-Path -LiteralPath $work).Path
    if ($target -ne $work -or (Split-Path $target) -ne $parent) { throw 'Unexpected pixel test path.' }
    Remove-Item -LiteralPath $target -Recurse -Force
    if (Test-Path -LiteralPath $work) { throw 'Pixel test cleanup failed.' }
}
