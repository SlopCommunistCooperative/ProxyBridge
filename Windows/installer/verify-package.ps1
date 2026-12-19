param([Parameter(Mandatory)][string]$Directory, [Parameter(Mandatory)][string]$Artifact)
$ErrorActionPreference = 'Stop'
$decoded = Join-Path $Directory 'inspected'
$unzipped = Join-Path $Directory 'unzipped'
[IO.Compression.ZipFile]::ExtractToDirectory("$Directory\$Artifact.zip", $unzipped)
$portable = "$unzipped\ProxyBridge NSH"

# Inspect the embedded cabinet and service tables without installing anything.
& "$Directory\wix\dark.exe" -nologo -x $decoded "$Directory\$Artifact.msi" -o "$Directory\installed.wxs"
if ($LASTEXITCODE) { throw 'MSI could not be opened' }
[xml]$xml = Get-Content "$Directory\installed.wxs" -Raw
$service = $xml.SelectSingleNode("//*[local-name()='ServiceInstall']")
$control = $xml.SelectSingleNode("//*[local-name()='ServiceControl']")
if ($service.Name -ne 'ProxyBridgeNSHSvc' -or $service.Start -ne 'auto' -or
    $control.Name -ne $service.Name -or $control.Start -ne 'install' -or
    $control.Stop -ne 'both' -or $control.Remove -ne 'uninstall') { throw 'Incorrect MSI service lifecycle' }
if (!$xml.SelectSingleNode("//*[local-name()='RegistryValue' and @Name='[UserSID]']")) { throw 'Missing user grant' }
if (!(Test-Path "$portable\ProxyBridgeEngine.exe") -or (Test-Path "$portable\ProxyBridgeNSHSvc.exe")) {
    throw 'Wrong portable engine'
}
$files = $xml.SelectNodes("//*[local-name()='File']")
$allFiles = @(Get-ChildItem -LiteralPath $portable -Recurse -File)
if ($files.Count -ne $allFiles.Count) { throw "MSI/ZIP file counts differ ($($files.Count) and $($allFiles.Count))" }
foreach ($name in 'ProxyBridge NSH.exe','ProxyBridgeCore.dll','ProxyBridgeNSHSvc.exe','WinDivert.dll','WinDivert64.sys','bundle.nshc','dxcompiler.dll') {
    if ($name -notin $files.Name) { throw "Missing MSI component $name" }
}
foreach ($file in $files) {
    $name = if ($file.Name -eq 'ProxyBridgeNSHSvc.exe') { 'ProxyBridgeEngine.exe' } else { $file.Name }
    $parent = $file.ParentNode.ParentNode
    while ($parent -and $parent.Id -ne 'AppFolder') {
        if ($parent.LocalName -ne 'Directory') { throw "Unexpected target for $name" }
        $name = Join-Path $parent.Name $name
        $parent = $parent.ParentNode
    }
    if (!$parent -or (Get-FileHash -LiteralPath "$portable\$name").Hash -ne
        (Get-FileHash -LiteralPath "$decoded\File\$($file.Id)").Hash) { throw "Payload mismatch for $name" }
}
Write-Output "Checked $($files.Count) files and MSI service controls"
$previous = $env:PB_PORTABLE_TEST
$env:PB_PORTABLE_TEST = $portable
try {
    cargo test --locked --manifest-path "$PSScriptRoot\..\ProxyBridge-NSH\engine\Cargo.toml" -- --ignored packaged_engine
    if ($LASTEXITCODE) { throw 'Packaged engine failed' }
} finally {
    $env:PB_PORTABLE_TEST = $previous
}
