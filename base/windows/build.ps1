param([string]$Package)
$ErrorActionPreference='Stop'
$version='1.0.3537.50'
$bin=Join-Path $PSScriptRoot 'bin'
$src=Join-Path $PSScriptRoot 'src'
$cache=Join-Path $PSScriptRoot '.cache'
New-Item -ItemType Directory -Force -Path $bin,$cache | Out-Null
if (!$Package) {
    $Package=Join-Path $cache 'webview2.nupkg'
    if (!(Test-Path -LiteralPath $Package)) {
        Invoke-WebRequest -UseBasicParsing "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$version/microsoft.web.webview2.$version.nupkg" -OutFile $Package
    }
}
if ((Get-FileHash -LiteralPath $Package -Algorithm SHA256).Hash -ne '5ea526bbd728adda0da4d31219267e96460494a427e4894c4e09d9f320f4b9aa') { throw 'Unexpected WebView2 package hash' }
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive=[IO.Compression.ZipFile]::OpenRead((Resolve-Path -LiteralPath $Package).Path)
try {
    foreach($name in 'lib/net462/Microsoft.Web.WebView2.Core.dll','runtimes/win-x64/native/WebView2Loader.dll','LICENSE.txt','NOTICE.txt'){
        $entry=$archive.GetEntry($name)
        if (!$entry) { throw "Missing $name" }
        [IO.Compression.ZipFileExtensions]::ExtractToFile($entry,(Join-Path $bin $entry.Name),$true)
    }
} finally { $archive.Dispose() }
& "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /platform:x64 /target:winexe /optimize+ /codepage:65001 "/out:$bin\DoujiaDay.exe" "/win32manifest:$src\app.manifest" /reference:System.Drawing.dll /reference:System.Windows.Forms.dll /reference:System.Web.Extensions.dll "/reference:$bin\Microsoft.Web.WebView2.Core.dll" "$src\Shell.cs" "$src\LayeredSurface.cs" "$src\NativePopup.cs"
if($LASTEXITCODE -ne 0){ throw "Build failed" }
Write-Output "$bin\DoujiaDay.exe"
