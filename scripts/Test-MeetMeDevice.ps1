# Read-only device diagnostics. Requires Android SDK platform-tools and USB debugging on a consenting test device.
# Does not install/uninstall apps, access messages or capture user credentials.
$ErrorActionPreference = 'Stop'
$Sdk = $env:ANDROID_HOME
if (-not $Sdk) { $Sdk = Join-Path $env:LOCALAPPDATA 'Android\Sdk' }
$Adb = Join-Path $Sdk 'platform-tools\adb.exe'
if (-not (Test-Path $Adb)) { throw 'Install Android SDK platform-tools first.' }
$DeviceList = & $Adb devices
$Connected = @($DeviceList | Where-Object { $_ -match '\sdevice$' })
if ($Connected.Count -ne 1) { throw 'Connect exactly one authorized test phone, then retry.' }
$Package = 'io.github.yogeshdev02.meetme'
Write-Host 'Android version:'; & $Adb shell getprop ro.build.version.release
Write-Host 'Total device RAM:'; & $Adb shell cat /proc/meminfo | Select-String '^MemTotal:'
Write-Host 'Installed app version:'; & $Adb shell dumpsys package $Package | Select-String 'versionName=|versionCode='
Write-Host 'Open MeetMe and sign in normally; test the feed, chat, camera, gallery, offline queue/reconnect, calls and notifications, then press Enter.'
Read-Host | Out-Null
Write-Host 'App memory snapshot:'; & $Adb shell dumpsys meminfo $Package | Select-String 'TOTAL PSS:|TOTAL RSS:|TOTAL SWAP PSS:|TOTAL:'
Write-Host 'Manual test still needs to be recorded: fluid scrolling, no hang, offline text delivery, camera save/share, actual second-account messages and closed-app notifications. A memory snapshot alone is not a pass.'
