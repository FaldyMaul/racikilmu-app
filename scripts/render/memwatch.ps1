# Peak memory of a process and everything it starts (headless browser, ffmpeg), sampled about once a second.
# Windows working set, like the numbers in docs/LOCAL_RENDER_SPEC.md. Writes a one-line JSON summary to -Out
# when the watched process exits:
#   peakTotalMb       all processes together at their highest moment
#   peakByProcessMb   per program name (all its processes together), each at its own highest moment
#   peakByKindMb      Chrome/Edge processes by kind (browser, renderer = a tab, gpu-process, utility), summed per kind
#   peakSingleMb      the biggest single process, and its kind
#   powershell -File scripts/render/memwatch.ps1 -RootPid 1234 -Out peak.json
param([int]$RootPid, [string]$Out)
$peak = 0; $peakBy = @{}; $peakKind = @{}; $single = 0; $singleKind = ''; $samples = 0
function KindOf($p) {
  $c = [string]$p.CommandLine
  if ($c -match '--type=([a-z-]+)') { return "$($p.Name):$($Matches[1])" }
  return "$($p.Name):main"
}
while (Get-Process -Id $RootPid -ErrorAction SilentlyContinue) {
  $all = Get-CimInstance Win32_Process -Property ProcessId, ParentProcessId, WorkingSetSize, Name, CommandLine
  $kids = @{}; foreach ($p in $all) { if (-not $kids.ContainsKey($p.ParentProcessId)) { $kids[$p.ParentProcessId] = @() }; $kids[$p.ParentProcessId] += $p }
  $tree = @(); $root = $all | Where-Object { $_.ProcessId -eq $RootPid }; if ($root) { $tree += $root }
  $todo = New-Object System.Collections.Stack; $todo.Push([uint32]$RootPid)
  while ($todo.Count) { $id = $todo.Pop(); foreach ($c in @($kids[$id])) { if ($c) { $tree += $c; $todo.Push($c.ProcessId) } } }
  $total = 0; $byName = @{}; $byKind = @{}
  foreach ($p in $tree) {
    $ws = [int64]$p.WorkingSetSize; $total += $ws
    $byName[$p.Name] = [int64]$byName[$p.Name] + $ws
    $k = KindOf $p; $byKind[$k] = [int64]$byKind[$k] + $ws
    if ($ws -gt $single) { $single = $ws; $singleKind = $k }
  }
  $samples++
  if ($total -gt $peak) { $peak = $total }
  foreach ($k in $byName.Keys) { if ($byName[$k] -gt [int64]$peakBy[$k]) { $peakBy[$k] = $byName[$k] } }
  foreach ($k in $byKind.Keys) { if ($byKind[$k] -gt [int64]$peakKind[$k]) { $peakKind[$k] = $byKind[$k] } }
  Start-Sleep -Milliseconds 500
}
$mb = @{}; foreach ($k in $peakBy.Keys) { $mb[$k] = [math]::Round($peakBy[$k] / 1MB) }
$kb = @{}; foreach ($k in $peakKind.Keys) { $kb[$k] = [math]::Round($peakKind[$k] / 1MB) }
@{ peakTotalMb = [math]::Round($peak / 1MB); peakByProcessMb = $mb; peakByKindMb = $kb; peakSingleMb = [math]::Round($single / 1MB); peakSingleKind = $singleKind; samples = $samples } | ConvertTo-Json -Compress | Out-File -Encoding utf8 $Out
