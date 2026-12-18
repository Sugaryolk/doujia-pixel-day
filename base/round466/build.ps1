# Run in an activated ESP-IDF 5.5.6 PowerShell. Build only, never flashes.
[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
if (!$env:IDF_PATH -or !(Test-Path "$env:IDF_PATH/tools/cmake/project.cmake")) {
    throw 'Activate ESP-IDF 5.5.6 first.'
}
$python=(Get-Command python.exe).Path
$cmake=(Get-Command cmake.exe).Path
$prev=$env:IDF_COMPONENT_MANAGER
$root=$PSScriptRoot
$drive=$null
try {
    $env:IDF_COMPONENT_MANAGER='0'
    if ($root -match '[^a-zA-Z0-9_:/\\.-]') {
        $free= @('Q:','R:','S:','T:','U:','V:','W:','X:','Y:','Z:') |
            Where-Object { !(Test-Path ($_+'\')) } | Select-Object -First 1
        if (!$free) { throw 'Please extract to a short ASCII path.' }
        subst.exe $free $root
        if ($LASTEXITCODE -ne 0) { throw 'Temporary path mapping failed.' }
        $drive=$free
        $root=$drive+'/'
    }
    $out=Join-Path $root 'build'
    & $cmake -S $root -B $out -G Ninja "-DPYTHON=$python" -DESP_PLATFORM=1 -DCCACHE_ENABLE=0
    if ($LASTEXITCODE -ne 0) { throw 'Configure failed. Retry from a fresh folder.' }
    & $cmake --build $out --parallel 8
    if ($LASTEXITCODE -ne 0) { throw 'Compilation failed.' }
    Write-Output 'Built build/doujia_round466.bin. See README.md before flashing.'
} finally {
    if ($drive) { subst.exe $drive /D }
    $env:IDF_COMPONENT_MANAGER=$prev
}
