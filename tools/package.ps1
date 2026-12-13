$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$dist = Join-Path $repo 'dist'
$relativeRelease = 'dist/gullpost-0.1.0'
$release = Join-Path $repo $relativeRelease
$zip = Join-Path $dist 'gullpost-0.1.0-offline.zip'
New-Item -ItemType Directory -Force $release | Out-Null
New-Item -ItemType File -Force (Join-Path $dist '.gdignore') | Out-Null
Push-Location $repo
try {
    godot --headless --path . --export-release Web "$relativeRelease/index.html"
    if ($LASTEXITCODE -ne 0) { throw "Godot export failed with exit code $LASTEXITCODE." }
    foreach ($name in @('board.html','board.js','booth-guide.html','GODOT-NOTICES.txt','launch.js','postmark.svg','score-bridge.js','serve.py','site.css','Start-Booth.cmd')) {
        Copy-Item -LiteralPath (Join-Path $repo "booth/$name") -Destination $release -Force
    }
    foreach ($name in @('LICENSE','THIRD-PARTY-NOTICES.md')) {
        if (Test-Path -LiteralPath (Join-Path $repo $name)) {
            Copy-Item -LiteralPath (Join-Path $repo $name) -Destination $release -Force
        }
    }
    $releaseFiles = @(Get-ChildItem -LiteralPath $release -File | Where-Object { $_.Extension -ne '.import' } | ForEach-Object FullName)
    Compress-Archive -LiteralPath $releaseFiles -DestinationPath $zip -CompressionLevel Optimal -Force
    Get-FileHash -Algorithm SHA256 $zip
} finally {
    Pop-Location
}
