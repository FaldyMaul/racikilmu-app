# Run scripts/render/bench.ts and measure the peak memory of it and its children (browser, ffmpeg).
#   powershell -File scripts/render/measure.ps1 -Data <server-data copy> -Course <id> -Video <id> -Tag <name> [-LowMemory]
param([string]$Data, [string]$Course, [string]$Video, [string]$Tag, [switch]$LowMemory, [string]$Assets)
$app = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$outDir = Join-Path $Data '_bench'; New-Item -ItemType Directory -Force $outDir | Out-Null
$env:RACIKILMU_DATA = $Data
if ($Assets) { $env:RACIKILMU_ASSETS = $Assets }
if ($LowMemory) { $env:RACIKILMU_LOW_MEMORY = '1' } else { Remove-Item Env:RACIKILMU_LOW_MEMORY -ErrorAction SilentlyContinue }
$log = Join-Path $outDir "$Tag.log"; $res = Join-Path $outDir "$Tag.json"; $mem = Join-Path $outDir "$Tag.mem.json"
$p = Start-Process -FilePath (Get-Command node).Source -ArgumentList @("`"$app\scripts\render\bench.ts`"", $Course, $Video, "`"$res`"") -WorkingDirectory $app -PassThru -NoNewWindow -RedirectStandardOutput $log -RedirectStandardError "$log.err"
& (Join-Path $PSScriptRoot 'memwatch.ps1') -RootPid $p.Id -Out $mem
$p.WaitForExit()
Get-Content $res -ErrorAction SilentlyContinue | Select-Object -First 8
Get-Content $mem
Get-Content "$log.err" -ErrorAction SilentlyContinue | Select-Object -Last 20
