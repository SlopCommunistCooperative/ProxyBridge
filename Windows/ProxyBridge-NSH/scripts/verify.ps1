param([switch]$WithService, [switch]$Package)
$ErrorActionPreference = 'Stop'
Push-Location -LiteralPath (Join-Path $PSScriptRoot '..')
try {
    foreach ($manifest in 'engine/Cargo.toml', 'ext/proxybridge-nsh-native/Cargo.toml') {
        cargo fmt --manifest-path $manifest --check
        if ($LASTEXITCODE) { throw "Formatting failed for $manifest" }
        cargo clippy --locked --manifest-path $manifest --all-targets -- -D warnings
        if ($LASTEXITCODE) { throw "Clippy failed for $manifest" }
    }
    cargo test --locked --manifest-path engine/Cargo.toml
    if ($LASTEXITCODE) { throw 'Engine tests failed' }
    if ($WithService) {
        cargo test --locked --manifest-path engine/Cargo.toml -- --ignored service_ --test-threads=1
        if ($LASTEXITCODE) { throw 'ProxyBridgeSvc check failed' }
    }
    & "$PSScriptRoot\nsh.ps1" check
    if ($LASTEXITCODE) { throw 'Type check failed' }
    & "$PSScriptRoot\nsh.ps1" build
    if ($LASTEXITCODE) { throw 'Bundle failed' }
    & "$PSScriptRoot\nsh.ps1" test --junit .nsh/headless.xml
    if ($LASTEXITCODE) { throw 'Headless tests failed' }
    & "$PSScriptRoot\nsh.ps1" test --target windows --headless --junit .nsh/windows.xml
    if ($LASTEXITCODE) { throw 'Windows tests failed' }
    $originalAppData = $env:LOCALAPPDATA
    $isolated = Join-Path (Get-Location) ('.nsh\profile-' + [guid]::NewGuid().ToString('N'))
    $test = "$isolated.test.tsx"
    New-Item -ItemType Directory -Path $isolated | Out-Null
    Copy-Item -LiteralPath 'tests\ProfileRoundtrip.tsx' -Destination $test
    try {
        $env:LOCALAPPDATA = $isolated
        & "$PSScriptRoot\nsh.ps1" test $test --target windows --headless --junit .nsh/profile.xml
        if ($LASTEXITCODE) { throw 'Saving or restoring the test profile failed' }
        $file = Join-Path $isolated 'ProxyBridge-NSH\profile.dat'
        if (!(Test-Path -LiteralPath $file)) { throw 'No isolated profile found' }
        Remove-Item -LiteralPath $file
        [IO.Directory]::Delete((Split-Path -Parent $file))
        if (0 -eq @(Get-ChildItem -LiteralPath $isolated -Force).Count) {
            [IO.Directory]::Delete($isolated)
        }
    } finally {
        $env:LOCALAPPDATA = $originalAppData
        Remove-Item -LiteralPath $test
    }
    if ($Package) {
        & "$PSScriptRoot\nsh.ps1" package --target windows --out dist
        if ($LASTEXITCODE) { throw 'Windows packaging failed' }
    }
} finally {
    Pop-Location
}
