param(
    [int]$Port = 0
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $Root

$SrcPath = Join-Path $Root "server\ThozhanServer.cs"
$Src = Get-Content $SrcPath -Raw

Add-Type -TypeDefinition $Src -ReferencedAssemblies System.Web.Extensions
[ThozhanAI.Program]::StartServer($Root, $Port)
