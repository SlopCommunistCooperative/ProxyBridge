param(
    [Parameter(Mandatory)][string]$Sdk,
    [Parameter(Mandatory)][string]$Destination
)
$ErrorActionPreference = 'Stop'
$source = (Resolve-Path "$PSScriptRoot\..\src").Path
$vswhere = Join-Path ([Environment]::GetFolderPath('ProgramFilesX86')) 'Microsoft Visual Studio\Installer\vswhere.exe'
$vs = & $vswhere -latest -products '*' -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
if (!$vs) { throw 'MSVC x64 build tools are required' }
& "$vs\Common7\Tools\Launch-VsDevShell.ps1" -Arch amd64 -HostArch amd64 -SkipAutomaticLocation

function Invoke-Compiler([string]$Tool, [string[]]$Arguments) {
    & $Tool @Arguments
    if ($LASTEXITCODE) { throw "$Tool failed ($LASTEXITCODE)" }
}
$compile = @('/nologo','/O2','/MT','/GS','/guard:cf','/utf-8','/DNDEBUG','/D_CRT_SECURE_NO_WARNINGS')
$link = @('/link','/DYNAMICBASE','/NXCOMPAT','/HIGHENTROPYVA','/guard:cf','/OPT:REF','/OPT:ICF','/RELEASE')
Push-Location -LiteralPath $Destination
try {
    Invoke-Compiler rc @('/nologo',"/I$source","/I$source\..\gui\res",'/fo','core.res',"$source\core.rc")
    $files = (Get-ChildItem -LiteralPath $source -Filter '*.c' -File | Sort-Object Name).FullName
    Invoke-Compiler cl ($compile + @('/LD','/DPROXYBRIDGE_EXPORTS','/D_WINSOCK_DEPRECATED_NO_WARNINGS',"/I$Sdk\include") +
        $files + 'core.res' + $link + @("/LIBPATH:$Sdk\x64",'WinDivert.lib','ws2_32.lib','iphlpapi.lib','/OUT:ProxyBridgeCore.dll'))
    Invoke-Compiler rc @('/nologo',"/I$source\service","/I$source\..\gui\res",'/fo','svc.res',"$source\service\svc.rc")
    Invoke-Compiler cl ($compile + @('/DUNICODE','/D_UNICODE','/DPB_NSH',"$source\service\pb_service.c",'svc.res') +
        $link + @('/SUBSYSTEM:CONSOLE','advapi32.lib','/OUT:ProxyBridgeEngine.exe'))
} finally {
    Pop-Location
}
