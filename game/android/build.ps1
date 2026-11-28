param(
    [string]$SdkRoot = $env:ANDROID_HOME,
    [string]$JdkRoot = $env:JAVA_HOME,
    [string]$WebRoot = (Join-Path $PSScriptRoot '..\www'),
    [string]$OutFile = (Join-Path $PSScriptRoot '..\dist\dragon-atlas.apk')
)
$ErrorActionPreference = 'Stop'

if (!$SdkRoot) { $SdkRoot = $env:ANDROID_SDK_ROOT }
if (!$SdkRoot) { $SdkRoot = Join-Path $env:LOCALAPPDATA 'Android\Sdk' }
if (!$JdkRoot -or !(Test-Path (Join-Path $JdkRoot 'bin\javac.exe'))) {
    $JdkRoot = Join-Path $env:ProgramFiles 'Android\Android Studio\jbr'
}

$buildTools = Join-Path $SdkRoot 'build-tools\36.0.0'
$platform = Join-Path $SdkRoot 'platforms\android-35\android.jar'
$java = Join-Path $JdkRoot 'bin\java.exe'
$javac = Join-Path $JdkRoot 'bin\javac.exe'
$jar = Join-Path $JdkRoot 'bin\jar.exe'
$keytool = Join-Path $JdkRoot 'bin\keytool.exe'
$aapt = Join-Path $buildTools 'aapt2.exe'
$zipalign = Join-Path $buildTools 'zipalign.exe'
$signer = Join-Path $buildTools 'lib\apksigner.jar'
$d8 = Join-Path $buildTools 'lib\d8.jar'
foreach ($file in @($platform, $java, $javac, $jar, $keytool, $aapt, $zipalign, $signer, $d8)) {
    if (!(Test-Path -LiteralPath $file -PathType Leaf)) { throw "Required tool missing: $file" }
}
# A normal APK build always compiles the current TypeScript sources first.
if (!$PSBoundParameters.ContainsKey('WebRoot')) {
    $gameRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
    & npm.cmd --prefix $gameRoot run build
    if ($LASTEXITCODE -ne 0) { throw 'React build failed. Install locked dependencies with npm ci in game/.' }
}
$WebRoot = (Resolve-Path -LiteralPath $WebRoot).Path
if (!(Test-Path -LiteralPath (Join-Path $WebRoot 'index.html') -PathType Leaf)) {
    throw "Missing game entry point: $WebRoot\index.html"
}

function Run([string]$program, [string[]]$arguments) {
    & $program @arguments
    if ($LASTEXITCODE -ne 0) { throw "$program failed with exit code $LASTEXITCODE" }
}

# Each invocation works in its own temporary directory. Publish only a verified package.
$tempRoot = [IO.Path]::GetFullPath([IO.Path]::GetTempPath())
$work = Join-Path $tempRoot ('dragon-atlas-build-' + [Guid]::NewGuid().ToString('N'))
$classes = Join-Path $work 'classes'
$dex = Join-Path $work 'dex'
[void][IO.Directory]::CreateDirectory($classes)
[void][IO.Directory]::CreateDirectory($dex)
try {
    $resources = Join-Path $work 'resources.zip'
    $unsigned = Join-Path $work 'unsigned.apk'
    $aligned = Join-Path $work 'aligned.apk'
    $signed = Join-Path $work 'signed.apk'
    $activityJar = Join-Path $work 'activity.jar'
    $resourceRoot = Join-Path $work 'res'
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'res') -Destination $resourceRoot -Recurse
    $iconRoot = Join-Path $resourceRoot 'drawable-nodpi'
    [void][IO.Directory]::CreateDirectory($iconRoot)
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot '..\www\assets\crest.jpg') `
        -Destination (Join-Path $iconRoot 'dragon_atlas.jpg')
    Run $aapt @('compile', '--dir', $resourceRoot, '-o', $resources)
    Run $aapt @('link', '-o', $unsigned, '-I', $platform, '--manifest',
        (Join-Path $PSScriptRoot 'AndroidManifest.xml'), $resources)
    $sources = @(Get-ChildItem -LiteralPath (Join-Path $PSScriptRoot 'src') -Filter '*.java' -Recurse -File |
        Select-Object -ExpandProperty FullName)
    Run $javac (@('-encoding', 'UTF-8', '--release', '8', '-Xlint:-options',
        '-classpath', $platform, '-d', $classes) + $sources)
    Run $jar @('cf', $activityJar, '-C', $classes, '.')
    Run $java @('-cp', $d8, 'com.android.tools.r8.D8', '--release', '--min-api', '26',
        '--lib', $platform, '--output', $dex, $activityJar)

    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $archive = [IO.Compression.ZipFile]::Open($unsigned, [IO.Compression.ZipArchiveMode]::Update)
    try {
        [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
            $archive, (Join-Path $dex 'classes.dex'), 'classes.dex', [IO.Compression.CompressionLevel]::Optimal)
        # Android's AssetManager resolves slash-separated ZIP entries on all build hosts.
        foreach ($file in Get-ChildItem -LiteralPath $WebRoot -Recurse -File) {
            $relative = $file.FullName.Substring($WebRoot.TrimEnd('\').Length + 1).Replace('\', '/')
            [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
                $archive, $file.FullName, ('assets/' + $relative), [IO.Compression.CompressionLevel]::Optimal)
        }
    } finally {
        $archive.Dispose()
    }
    Run $zipalign @('-f', '4', $unsigned, $aligned)

    # Keep this local signing identity for updates that preserve installed saves.
    $local = Join-Path $PSScriptRoot '.local'
    [void][IO.Directory]::CreateDirectory($local)
    $key = Join-Path $local 'atlas.p12'
    $passwordFile = Join-Path $local 'atlas.pass'
    if (!(Test-Path -LiteralPath $key)) {
        $bytes = New-Object byte[] 32
        $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
        try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
        [IO.File]::WriteAllText($passwordFile, [Convert]::ToBase64String($bytes), [Text.Encoding]::ASCII)
        Run $keytool @('-genkeypair', '-keystore', $key, '-storetype', 'PKCS12', '-storepass:file',
            $passwordFile, '-alias', 'atlas', '-keyalg', 'RSA', '-keysize', '3072', '-validity', '10000',
            '-dname', 'CN=Dragon Atlas Local')
    }
    Run $java @('-jar', $signer, 'sign', '--ks', $key, '--ks-pass', ('file:' + $passwordFile),
        '--ks-key-alias', 'atlas', '--v4-signing-enabled', 'false', '--out', $signed, $aligned)
    Run $java @('-jar', $signer, 'verify', '--verbose', $signed)
    Run $zipalign @('-c', '4', $signed)
    $destination = [IO.Path]::GetFullPath($OutFile)
    [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($destination))
    [IO.File]::Copy($signed, $destination, $true)
    Write-Output "APK: $destination"
} finally {
    $resolved = (Resolve-Path -LiteralPath $work).Path
    if ([IO.Path]::GetDirectoryName($resolved) -eq $tempRoot.TrimEnd('\') -and
            [IO.Path]::GetFileName($resolved) -match '^dragon-atlas-build-[0-9a-f]{32}$') {
        Remove-Item -LiteralPath $resolved -Recurse -Force
    }
}
