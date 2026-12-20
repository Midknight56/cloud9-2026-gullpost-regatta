$ErrorActionPreference = 'Stop'

$projectRoot = Split-Path -Parent $PSScriptRoot
$godot = (Get-Command -Name 'Godot_v4.7.2-stable_win64_console.exe' -ErrorAction Stop).Source
$appDataRoot = Join-Path ([System.IO.Path]::GetTempPath()) ('Gullpost-Regatta-pixels-' + [guid]::NewGuid().ToString('N'))
$oldAppData = $env:APPDATA
$oldLocalAppData = $env:LOCALAPPDATA
$oldXdgDataHome = $env:XDG_DATA_HOME
$oldXdgConfigHome = $env:XDG_CONFIG_HOME
$stopwatch = [System.Diagnostics.Stopwatch]::StartNew()

[System.IO.Directory]::CreateDirectory($appDataRoot) | Out-Null
try {
	$env:APPDATA = $appDataRoot
	$env:LOCALAPPDATA = $appDataRoot
	$env:XDG_DATA_HOME = $appDataRoot
	$env:XDG_CONFIG_HOME = $appDataRoot
	foreach ($suite in @('scene_pixels', 'hud_pixels', 'screens_pixels')) {
		Write-Host "Running $suite with a 64x64 off-screen render window and dummy audio."
		$arguments = @('--path', $projectRoot, '--screen', '1', '--resolution', '64x64', '--position', '-6000,-6000',
			'--audio-driver', 'Dummy', '--script', "res://tests/$suite.gd")
		& $godot @arguments
		if ($LASTEXITCODE -ne 0) {
			throw "$suite failed with exit code $LASTEXITCODE."
		}
	}
	$stopwatch.Stop()
	Write-Host ("Pixel suites completed in {0:N1}s." -f $stopwatch.Elapsed.TotalSeconds)
	if ($stopwatch.Elapsed.TotalSeconds -ge 60) {
		throw "Pixel suites took 60 seconds or longer."
	}
} finally {
	$env:APPDATA = $oldAppData
	$env:LOCALAPPDATA = $oldLocalAppData
	$env:XDG_DATA_HOME = $oldXdgDataHome
	$env:XDG_CONFIG_HOME = $oldXdgConfigHome
	if ([System.IO.Directory]::Exists($appDataRoot)) {
		[System.IO.Directory]::Delete($appDataRoot, $true)
	}
	Write-Host "Temporary Godot APPDATA removed."
}