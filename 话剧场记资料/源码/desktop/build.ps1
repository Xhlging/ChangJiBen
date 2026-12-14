param([ValidateSet("场记本","场记本-更新")][string]$OutputName="场记本")
$ErrorActionPreference = 'Stop'
$src = Split-Path -Parent $PSScriptRoot
$data = Split-Path -Parent $src
$root = Split-Path -Parent $data
$lib = Join-Path $data '运行组件'
& node (Join-Path $src 'build.cjs')
if ($LASTEXITCODE -ne 0) { throw 'HTML build failed' }
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$opts = @('/nologo','/target:winexe','/platform:x64','/optimize+','/codepage:65001',
    "/out:$root\$OutputName.exe","/win32icon:$PSScriptRoot\app.ico","/win32manifest:$PSScriptRoot\app.manifest",
    "/resource:$data\场记本.html,app.html",
    '/r:System.Windows.Forms.dll','/r:System.Drawing.dll','/r:System.Net.Http.dll','/r:System.Security.dll','/r:System.Web.Extensions.dll',
    "/r:$lib\Microsoft.Web.WebView2.Core.dll","/r:$lib\Microsoft.Web.WebView2.WinForms.dll")
& $compiler @opts "$PSScriptRoot\Desktop.cs" "$PSScriptRoot\Api.cs"
if ($LASTEXITCODE -ne 0) { throw 'EXE build failed' }
Get-Item -LiteralPath "$root\$OutputName.exe" | Select-Object -Property FullName,Length
