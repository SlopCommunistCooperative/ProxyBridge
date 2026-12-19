#requires -Version 7.0
param([string]$Cache)
$ErrorActionPreference = 'Stop'
$project = (Resolve-Path "$PSScriptRoot\..\ProxyBridge-NSH").Path
$version = (Get-Content "$project\nsh.json" -Raw | ConvertFrom-Json).version
$artifact = "ProxyBridge-NSH-v$version-windows-x64"
$release = Join-Path $project 'dist\windows-x64'
if (!$Cache) { $Cache = Join-Path $project '.release\cache' }
$null = New-Item -ItemType Directory -Force -Path $Cache, $release
$stage = (New-Item -ItemType Directory -Path (Join-Path $project ('.release\' + [IO.Path]::GetRandomFileName()))).FullName

function Run-Tool([string]$Tool, [string[]]$Arguments) {
    & $Tool @Arguments
    if ($LASTEXITCODE) { throw "$Tool failed ($LASTEXITCODE)" }
}

function Expand-Dependency([string]$Url, [string]$Digest, [string]$Folder) {
    $archive = Join-Path $Cache (Split-Path $Url -Leaf)
    if (!(Test-Path -LiteralPath $archive)) {
        Run-Tool curl.exe @('-fsSL','--retry','2','-o',$archive,$Url)
    }
    if ((Get-FileHash -LiteralPath $archive).Hash -ne $Digest) { throw "Checksum mismatch for $archive" }
    $null = New-Item -ItemType Directory -Path $Folder
    Run-Tool tar.exe @('-xf',$archive,'-C',$Folder)
}

Expand-Dependency 'https://github.com/basil00/WinDivert/releases/download/v2.2.2/WinDivert-2.2.2-A.zip' '63CB41763BB4B20F600B6DE04E991A9C2BE73279E317D4D82F237B150C5F3F15' "$stage\sdk"
Expand-Dependency 'https://github.com/wixtoolset/wix3/releases/download/wix3141rtm/wix314-binaries.zip' '6AC824E1642D6F7277D0ED7EA09411A508F6116BA6FAE0AA5F2C7DAA2FF43D31' "$stage\wix"
$sdk = "$stage\sdk\WinDivert-2.2.2-A"
$wix = "$stage\wix"
$bin = (New-Item -ItemType Directory -Path "$stage\bin").FullName
$payload = (New-Item -ItemType Directory -Path "$stage\ProxyBridge NSH").FullName
$engine = "$bin\ProxyBridgeEngine.exe"
if ((Get-AuthenticodeSignature "$sdk\x64\WinDivert64.sys").Status -ne 'Valid') {
    throw 'WinDivert64.sys signature verification failed'
}

Push-Location $project
try {
    & "$project\scripts\nsh.ps1" package --target windows --out "$stage\gui"
    if ($LASTEXITCODE) { throw 'NSH packaging failed' }
    & "$PSScriptRoot\build-engine.ps1" -Sdk $sdk -Destination $bin
    $app = "$stage\gui\ProxyBridge NSH"
    Copy-Item -LiteralPath "$app\nsh" -Recurse -Destination "$payload\nsh"
    Copy-Item -Path "$app\dxcompiler.*" -Destination $payload
    Copy-Item -LiteralPath "$bin\ProxyBridgeCore.dll","$sdk\x64\WinDivert.dll","$sdk\x64\WinDivert64.sys" -Destination $payload
    Copy-Item -LiteralPath "$sdk\LICENSE" -Destination "$payload\WinDivert.LICENSE.txt"
    Copy-Item -LiteralPath "$PSScriptRoot\..\..\LICENSE" -Destination "$payload\LICENSE.txt"
    Copy-Item -LiteralPath "$PSScriptRoot\USAGE.txt" -Destination "$payload\README.txt"
    $license = (Get-Content "$payload\LICENSE.txt" -Raw).Replace("\", "\\").Replace('{','\{').Replace('}','\}').Replace([string][char]13,'')
    $rtf = '{\rtf1\ansi{\fonttbl{\f0 Segoe UI;}}\f0\fs19 ' + $license.Replace([string][char]10,"\par ") + '\par See WinDivert.LICENSE.txt and dxcompiler.LICENSE-*.txt for third-party notices.}'
    [IO.File]::WriteAllText("$stage\License.rtf", $rtf, [Text.Encoding]::ASCII)

    # Harvest only the common runtime. WiX owns the app shortcut and service component.
    Run-Tool "$wix\heat.exe" @('dir',$payload,'-nologo','-ag','-srd','-sreg','-scom','-sfrag','-cg','RuntimeFiles','-dr','AppFolder','-var','var.Files','-out',"$stage\Runtime.wxs")
    Copy-Item -LiteralPath "$app\ProxyBridge NSH.exe" -Destination $payload
    Run-Tool "$wix\candle.exe" @('-nologo','-arch','x64',"-dVersion=$version","-dFiles=$payload","-dEngine=$engine","-dLicense=$stage\License.rtf",
        '-out',"$stage\", "$PSScriptRoot\ProxyBridgeNSH.wxs","$stage\Runtime.wxs")
    Run-Tool "$wix\light.exe" @('-nologo','-ext',"$wix\WixUIExtension.dll",'-cultures:zh-cn','-out',"$stage\$artifact.msi",
        "$stage\ProxyBridgeNSH.wixobj","$stage\Runtime.wixobj")

    Copy-Item -LiteralPath $engine -Destination $payload
    [IO.Compression.ZipFile]::CreateFromDirectory($payload, "$stage\$artifact.zip", [IO.Compression.CompressionLevel]::Optimal, $true)
    & "$PSScriptRoot\verify-package.ps1" -Directory $stage -Artifact $artifact
    foreach ($suffix in 'msi','zip') {
        Copy-Item -LiteralPath "$stage\$artifact.$suffix" -Destination $release -Force
    }
    $sums = foreach ($suffix in 'msi','zip') {
        (Get-FileHash "$release\$artifact.$suffix").Hash.ToLowerInvariant() + "  $artifact.$suffix"
    }
    Set-Content -LiteralPath "$release\SHA256SUMS.txt" -Value $sums -Encoding ascii
    Write-Output "Verified Windows packages in $release"
    $sums
} finally {
    Pop-Location
}
