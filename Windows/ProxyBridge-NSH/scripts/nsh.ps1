$ErrorActionPreference = 'Stop'
$tools = Join-Path $PSScriptRoot '..\.nsh\tools'

function Install-PinnedArchive([string]$Url, [string]$File, [string]$Hash, [string]$Executable) {
    if (Test-Path -LiteralPath (Join-Path $tools $Executable)) { return }
    New-Item -ItemType Directory -Path $tools -Force | Out-Null
    $archive = Join-Path $tools $File
    curl.exe -fsSL --retry 2 -o $archive $Url
    if ($LASTEXITCODE -ne 0) { throw "Could not download $File" }
    if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash -ne $Hash) {
        throw "SHA-256 mismatch for $File"
    }
    tar.exe -xf $archive -C $tools
    if ($LASTEXITCODE -ne 0) { throw "Could not unpack $File" }
    Remove-Item -LiteralPath $archive
}

Install-PinnedArchive 'https://github.com/longbridge/nsh/releases/download/v0.10.1/nsh-windows-x86_64.zip' 'nsh.zip' '85f8fd4be215834b92863a0fe882bab6fd4a35873017730331e6d3f253d0b896' 'nsh\bin\nsh.exe'
Install-PinnedArchive 'https://registry.npmjs.org/@typescript/typescript-win32-x64/-/typescript-win32-x64-7.0.2.tgz' 'tsc.tgz' '61fc4e141d2bc687db580e71bbfa63b9c209f0310645d82ca1b457eb3a24fd19' 'package\lib\tsc.exe'
$original = $env:NSH_TSC
Push-Location -LiteralPath (Join-Path $PSScriptRoot '..')
try {
    $env:NSH_TSC = (Resolve-Path -LiteralPath (Join-Path $tools 'package\lib\tsc.exe')).Path
    & (Join-Path $tools 'nsh\bin\nsh.exe') @args
    exit $LASTEXITCODE
} finally {
    Pop-Location
    $env:NSH_TSC = $original
}
