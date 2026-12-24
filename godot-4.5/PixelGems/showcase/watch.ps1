$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
$node='E:\Node\node.exe'
$cf='D:\our-days\tools\cloudflared.exe'
$log=Join-Path $PSScriptRoot 'watch.log'
$state=Join-Path $PSScriptRoot 'watch.json'
function Write-EventLine($Message) {
 Add-Content -LiteralPath $log -Encoding UTF8 -Value "$(Get-Date -Format s) $Message"
}
function Send-SiteAlert($Title,$Body) {
 Write-EventLine "$Title $Body"
 try {
  [void][Windows.UI.Notifications.ToastNotificationManager,Windows.UI.Notifications,ContentType=WindowsRuntime]
  [void][Windows.Data.Xml.Dom.XmlDocument,Windows.Data.Xml.Dom.XmlDocument,ContentType=WindowsRuntime]
  $xml=New-Object Windows.Data.Xml.Dom.XmlDocument
  $xml.LoadXml('<toast><visual><binding template="ToastGeneric"><text>'+[Security.SecurityElement]::Escape($Title)+'</text><text>'+[Security.SecurityElement]::Escape("play.pansenzs.cn  $Body")+'</text></binding></visual></toast>')
  $sender=[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('Microsoft.WindowsPowerShell')
  if($sender.Setting -and [string]$sender.Setting -ne 'Enabled'){throw 'Toast disabled'}
  $sender.Show([Windows.UI.Notifications.ToastNotification]::new($xml))
 } catch {
  Write-EventLine "Toast error $_"
  try { $shell=New-Object -ComObject WScript.Shell; $null=$shell.Popup($Body,3,$Title,64) } catch {Write-EventLine "Popup error $_"}
 }
}
function Get-Check($Mode){
 $result=& $node "$PSScriptRoot\probe.cjs" $Mode
 if(!$result){return 'no response'}
 return "$result".Trim()
}
function Get-PlayTunnel {
 Get-CimInstance Win32_Process -Filter "Name='cloudflared.exe'" | Where-Object {$_.ExecutablePath -eq $cf -and $_.CommandLine -match 'tunnel --config play\.yml run fingertip-play\s*$'}
}
function Start-WebSite {
 $listeners=@(Get-NetTCPConnection -LocalPort 18974 -State Listen -ErrorAction SilentlyContinue)
 foreach($l in $listeners){
  $proc=Get-CimInstance Win32_Process -Filter "ProcessId=$($l.OwningProcess)"
  if($proc.ExecutablePath -ne $node -or $proc.CommandLine -notmatch ' server\.cjs\s*$'){throw '端口被其他程序占用，未改动该程序'}
  Stop-Process -Id $proc.ProcessId -ErrorAction Stop
 }
 Start-Process $node -ArgumentList 'server.cjs' -WindowStyle Hidden -WorkingDirectory $PSScriptRoot
}
function Start-PlayTunnel {
 foreach($proc in @(Get-PlayTunnel)){Stop-Process -Id $proc.ProcessId}
 Start-Process $cf -ArgumentList 'tunnel --config play.yml run fingertip-play' -WindowStyle Hidden -WorkingDirectory $PSScriptRoot -RedirectStandardError "$PSScriptRoot\watch-tunnel.log"
}
function Save-Health($Active,$Message,$Stamp){
 @{active=$Active;status=$Message;checked=(Get-Date -Format s);attempt=$Stamp} | ConvertTo-Json | Set-Content -LiteralPath $state -Encoding UTF8
}
$prev=$null
if(Test-Path $state){try{$prev=Get-Content $state -Raw | ConvertFrom-Json}catch{}}
$now=[DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
$mode=if((Get-Date).Minute%5 -eq 0 -or $prev.active){'deep'}else{'remote'}
try{
 $local=Get-Check local
 $public=if($local -eq 'ok'){Get-Check $mode}else{'pending'}
 if($public -ne 'ok' -and $local -eq 'ok'){$public=Get-Check $mode}
 if($local -eq 'ok' -and $public -eq 'ok'){
  if($prev.active){Send-SiteAlert '试玩站已恢复' '本机和公网复查均已通过。'}
  Save-Health $false 'ok' 0
  return
 }
 $cause=if($local -ne 'ok'){"本机服务异常 $local"}else{"公网访问异常 $public"}
 if($prev.active -and ($now-[long]$prev.attempt) -lt 300){Save-Health $true $cause $prev.attempt;return}
 if(!$prev.active){Send-SiteAlert '试玩站发现故障，开始修复' $cause}
 Save-Health $true $cause $now
 $action='复查公网连接'
 if($local -ne 'ok' -and $local -notlike 'missing:*'){
  Start-WebSite
  $action='已重启网页服务'
  Start-Sleep 2
 }
 if(!(Get-PlayTunnel) -or $public -match ':(502|503|504|530|1033)$'){
  Start-PlayTunnel
  $action+='，已重启试玩隧道'
  Start-Sleep 7
 }
 $local=Get-Check local
 $public=Get-Check deep
 if($public -ne 'ok'){Start-Sleep 3;$public=Get-Check deep}
 if($local -eq 'ok' -and $public -eq 'ok'){
  Save-Health $false 'ok' 0
  Send-SiteAlert '试玩站已恢复' "$action，本机和公网复查通过。"
 }else{
  $msg="$action。本机 $local，公网 $public。将继续检查。"
  Save-Health $true $msg $now
  if(!$prev.active){Send-SiteAlert '试玩站尚未恢复' $msg}else{Write-EventLine $msg}
 }
}catch{
 $msg=$_.Exception.Message
 if(!$prev.active){Send-SiteAlert '试玩站检查或修复失败' $msg}
 Save-Health $true $msg $now
}
