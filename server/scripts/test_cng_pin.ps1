Add-Type -AssemblyName System.Security

$thumbprint = "8B3BD7563F344E3157F24B06F77C354A1000A0BE"
$cert = Get-Item "Cert:\CurrentUser\My\$thumbprint"

param (
    [string]$pin = ""
)

Write-Host "Cert Subject: $($cert.Subject)"
if ([string]::IsNullOrEmpty($pin)) {
    Write-Host "No PIN provided. Checking if PIN is required..."
} else {
    Write-Host "Testing with provided PIN..."
}
