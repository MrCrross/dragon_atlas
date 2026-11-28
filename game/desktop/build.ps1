#requires -Version 7.0

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true

$game = Split-Path -Parent $PSScriptRoot
$tauri = Join-Path $game 'node_modules/.bin/tauri.cmd'
if (-not (Test-Path -LiteralPath $tauri)) {
    throw 'Установите зависимости командой npm --prefix game ci из корня проекта.'
}

$target = 'x86_64-pc-windows-msvc'
$targetDir = Join-Path $PSScriptRoot 'target'
$release = Join-Path $targetDir "$target/release"
$config = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'tauri.conf.json') -Raw | ConvertFrom-Json
$version = (Get-Content -LiteralPath (Join-Path $game 'package.json') -Raw | ConvertFrom-Json).version
$setup = Join-Path $release "bundle/nsis/$($config.productName)_${version}_x64-setup.exe"
$output = Join-Path $game 'dist'

npm.cmd --prefix $game run build

$previousTargetDir = $env:CARGO_TARGET_DIR
Push-Location -LiteralPath $PSScriptRoot
try {
    $env:CARGO_TARGET_DIR = $targetDir
    & $tauri build --ci --target $target -- --locked
} finally {
    $env:CARGO_TARGET_DIR = $previousTargetDir
    Pop-Location
}

New-Item -ItemType Directory -Path $output -Force | Out-Null
Copy-Item -LiteralPath (Join-Path $release 'DragonAtlas.exe') -Destination (Join-Path $output 'DragonAtlas.exe')
Copy-Item -LiteralPath $setup -Destination (Join-Path $output 'DragonAtlas-Setup.exe')
Get-Item -LiteralPath (Join-Path $output 'DragonAtlas.exe'), (Join-Path $output 'DragonAtlas-Setup.exe')
