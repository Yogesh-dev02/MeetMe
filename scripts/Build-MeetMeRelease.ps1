# Run on your own Windows PC from an extracted, trusted MeetMe Android project.
# No passwords are stored in the project or passed to command-line arguments.
param(
  [string]$Keystore = (Join-Path $env:USERPROFILE '.meetme-signing\meetme-release.p12'),
  [string]$Alias = 'meetme-release',
  [string]$PreviousApk = ''
)
$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
if (-not $env:JAVA_HOME) { throw 'Set JAVA_HOME to your JDK 17 installation (Android Studio bundled JDK can also be used if it is JDK 17).' }
$Keytool = Join-Path $env:JAVA_HOME 'bin\keytool.exe'
if (-not (Test-Path $Keytool)) { throw 'keytool.exe not found under JAVA_HOME.' }
$Sdk = $env:ANDROID_HOME
if (-not $Sdk) { $Sdk = Join-Path $env:LOCALAPPDATA 'Android\Sdk' }
$Signer = Join-Path $Sdk 'build-tools\36.0.0\apksigner.bat'
$Aapt = Join-Path $Sdk 'build-tools\36.0.0\aapt.exe'
if (-not (Test-Path $Signer) -or -not (Test-Path $Aapt)) { throw 'Install Android SDK Build-Tools 36.0.0 in Android Studio SDK Manager.' }
if (-not (Test-Path $Keystore)) {
  $Parent = Split-Path -Parent $Keystore
  New-Item -ItemType Directory -Path $Parent -Force | Out-Null
  Write-Host "Creating a NEW release key at $Keystore. Keep it and its password backed up securely. This key cannot replace a differently signed installed app."
  & $Keytool -genkeypair -v -keystore $Keystore -storetype PKCS12 -alias $Alias -keyalg RSA -keysize 3072 -validity 10000 -dname 'CN=Meet Me Community,O=Meet Me Community'
  if ($LASTEXITCODE -ne 0 -or -not (Test-Path $Keystore)) { throw 'Keystore creation failed; no release built.' }
}
function Convert-Secret([Security.SecureString]$Secret) {
  $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($Secret)
  try { [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) }
  finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
}
function Get-Cert([string]$Apk) {
  $Output = & $Signer verify --print-certs $Apk 2>&1
  if ($LASTEXITCODE -ne 0) { throw "APK signature verification failed: $Apk" }
  $Line = $Output | Where-Object { $_ -match 'Signer #1 certificate SHA-256 digest:' } | Select-Object -First 1
  if (-not $Line) { throw 'Could not read signing certificate.' }
  ($Line -replace '^.*digest:\s*','').Trim().ToLowerInvariant()
}
$Secret = Read-Host 'Enter the keystore password (not saved or printed)' -AsSecureString
$env:MEET_RELEASE_STORE_FILE = (Resolve-Path $Keystore).Path
$env:MEET_RELEASE_STORE_PASSWORD = Convert-Secret $Secret
$env:MEET_RELEASE_KEY_ALIAS = $Alias
$env:MEET_RELEASE_KEY_PASSWORD = $env:MEET_RELEASE_STORE_PASSWORD  # standard PKCS12 single password
try {
  Push-Location $Root
  try {
    & .\gradlew.bat :app:assembleRelease :app:bundleRelease :app:lintRelease --no-daemon
    if ($LASTEXITCODE -ne 0) { throw 'Gradle release build failed.' }
    $Apk = Join-Path $Root 'app\build\outputs\apk\release\app-release.apk'
    $Aab = Join-Path $Root 'app\build\outputs\bundle\release\app-release.aab'
    if (-not (Test-Path $Apk) -or -not (Test-Path $Aab)) { throw 'Signed APK/AAB outputs missing.' }
    $Cert = Get-Cert $Apk
    $Badging = & $Aapt dump badging $Apk
    if ($LASTEXITCODE -ne 0 -or -not ($Badging -match "package: name='io.github.yogeshdev02.meetme' versionCode='5' versionName='1.4'")) { throw 'Unexpected package or version. Do not publish.' }
    Write-Host "Signed APK verified: $Apk"
    Write-Host "Bundle: $Aab"
    Write-Host "Public signing certificate SHA-256: $Cert"
    Write-Host "APK SHA-256: $((Get-FileHash $Apk -Algorithm SHA256).Hash)"
    if ($PreviousApk) {
      $OldCert = Get-Cert (Resolve-Path $PreviousApk).Path
      if ($OldCert -eq $Cert) { Write-Host 'Same first signer fingerprint. Now verify actual upgrade on a test device.' }
      else { Write-Warning 'THE PREVIOUS APK USES A DIFFERENT KEY: in-place update is not possible. Do not advertise this as a compatible update. A clean install requires separate user choice after backing up data.' }
    } else { Write-Warning 'Previous APK signing fingerprint not checked. Do not publish as an in-place update until verified.' }
    if (-not (Test-Path (Join-Path $Root 'app\google-services.json'))) { Write-Warning 'Firebase Android configuration is absent. Native notifications are not ready.' }
  } finally { Pop-Location }
} finally {
  foreach ($Name in 'MEET_RELEASE_STORE_FILE','MEET_RELEASE_STORE_PASSWORD','MEET_RELEASE_KEY_ALIAS','MEET_RELEASE_KEY_PASSWORD') { Remove-Item "Env:$Name" -ErrorAction SilentlyContinue }
  if ($Secret) { $Secret.Dispose() }
}
