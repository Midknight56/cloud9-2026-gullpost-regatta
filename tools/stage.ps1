$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$stage = Join-Path $repo 'dist\stage'
New-Item -ItemType Directory -Force $stage | Out-Null
Push-Location $repo
try {
	godot '--headless' '--path' '.' '--export-release' 'Web' 'dist/stage/index.html'
	if ($LASTEXITCODE -ne 0) { throw "Godot export failed with exit code $LASTEXITCODE." }
	Get-ChildItem -LiteralPath (Join-Path $repo 'booth') -File -Force |
		Where-Object { $_.Extension -ne '.import' } |
		ForEach-Object { Copy-Item -LiteralPath $_.FullName -Destination $stage -Force }
	foreach ($name in @('LICENSE', 'THIRD-PARTY-NOTICES.md')) {
		Copy-Item -LiteralPath (Join-Path $repo $name) -Destination $stage -Force
	}
	Write-Output $stage
} finally {
	Pop-Location
}