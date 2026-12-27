$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$dist = Join-Path $repo 'dist'
$relativeRelease = 'dist/gullpost-0.5.0'
$release = Join-Path $repo $relativeRelease
$zip = Join-Path $dist 'gullpost-0.5.0-offline.zip'
New-Item -ItemType Directory -Force $release | Out-Null
New-Item -ItemType File -Force (Join-Path $dist '.gdignore') | Out-Null
Push-Location $repo
try {
    godot --headless --path . --export-release Web "$relativeRelease/index.html"
    if ($LASTEXITCODE -ne 0) { throw "Godot export failed with exit code $LASTEXITCODE." }
    node tools/gl-pool.cjs
    if ($LASTEXITCODE -ne 0) { throw "WebGL pool template mismatch." }
    node tests/gl-pool.cjs
    if ($LASTEXITCODE -ne 0) { throw "WebGL pool verification exited with code $LASTEXITCODE." }
    $boothFiles = @('board.html','board.js','booth-guide.html','booth.json','booth-logic.js','Fredoka-500.woff2','Fredoka-600.woff2',
        'Fredoka-700.woff2','FONT-LICENSES.txt','GODOT-NOTICES.txt','gull-stand.png','harbor-plate.jpg','launch.js','LilitaOne.woff2',
        'mascot-cheer.png','mascot-gasp.png','mascot-wink.png','postcard.html','postcard.js','postmark.svg','qrcodegen.js',
        'score-bridge.js','serve.py','site.css','Start-Booth.cmd')
    $notices = @('LICENSE','THIRD-PARTY-NOTICES.md')
    $engineFiles = @('index.html','index.js','index.wasm','index.pck','index.png',
        'index.audio.worklet.js','index.audio.position.worklet.js')
    foreach ($name in $boothFiles) {
        Copy-Item -LiteralPath (Join-Path $repo "booth/$name") -Destination $release -Force
    }
    foreach ($name in $notices) {
        Copy-Item -LiteralPath (Join-Path $repo $name) -Destination $release -Force
    }
    $releaseFiles = @($engineFiles + $boothFiles + $notices | ForEach-Object {
        (Get-Item -LiteralPath (Join-Path $release $_)).FullName
    })
    Compress-Archive -LiteralPath $releaseFiles -DestinationPath $zip -CompressionLevel Optimal -Force
    python -B "$repo/tests/package_check.py" --extract
    if ($LASTEXITCODE -ne 0) { throw "Booth ZIP verification exited with code $LASTEXITCODE." }
} finally {
    Pop-Location
}
