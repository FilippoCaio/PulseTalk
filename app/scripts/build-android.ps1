$ErrorActionPreference = 'Stop'

$sdk = $env:ANDROID_HOME
if (-not $sdk) { $sdk = $env:ANDROID_SDK_ROOT }
if (-not $sdk -and $env:LOCALAPPDATA) {
  $sdk = Join-Path $env:LOCALAPPDATA 'Android\Sdk'
}

if (-not $sdk -or -not (Test-Path -LiteralPath $sdk)) {
  throw 'SDK Android non trovato. Installalo da Android Studio oppure imposta ANDROID_HOME.'
}

$env:ANDROID_HOME = $sdk
$env:ANDROID_SDK_ROOT = $sdk

# Gradle 8.11 non legge le classi di Java 25 ("Unsupported class file major
# version 69"), e il java nel PATH puo' essere proprio quello. Il JDK 17 che
# Android Studio porta con se' (jbr) va sempre bene: lo si usa quando nessuno
# ha scelto un JAVA_HOME.
$jbr = 'C:\Program Files\Android\Android Studio\jbr'
if (-not $env:JAVA_HOME -and (Test-Path -LiteralPath $jbr)) {
  $env:JAVA_HOME = $jbr
  $env:Path = "$jbr\bin;$env:Path"
}

Push-Location (Join-Path $PSScriptRoot '..\android')
try {
  & .\gradlew.bat assembleDebug
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
} finally {
  Pop-Location
}

Write-Host 'APK: android\app\build\outputs\apk\debug\app-debug.apk'
