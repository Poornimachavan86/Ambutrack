$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

Get-Content .env | ForEach-Object {
    if ($_ -match '^([^#][^=]*)=(.*)$') {
        Set-Item -Path "Env:$($Matches[1])" -Value $Matches[2]
    }
}

if (-not $env:MEDIROUTE_TELEMETRY_KEY) {
    throw "MEDIROUTE_TELEMETRY_KEY is missing from iot/node-red/.env"
}

& node-red
