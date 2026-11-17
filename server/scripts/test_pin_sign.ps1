param (
    [string]$Pin = ""
)

Add-Type -AssemblyName System.Security

$thumbprint = "8B3BD7563F344E3157F24B06F77C354A1000A0BE"
$cert = Get-Item "Cert:\CurrentUser\My\$thumbprint"

Write-Host "Cert: $($cert.Subject)"

if ([string]::IsNullOrEmpty($Pin)) {
    Write-Host "No PIN provided. Exiting test safely."
    exit 0
}

Write-Host "Attempting sign with PIN..."
$secPin = New-Object System.Security.SecureString
$Pin.ToCharArray() | ForEach-Object { $secPin.AppendChar($_) }

$csp = New-Object System.Security.Cryptography.CspParameters(1, "PROXKey CSP India V3.0", "aa76ec54-a669-4cc6-8962-092d82d73a2f")
$csp.KeyPassword = $secPin

try {
    $rsa = New-Object System.Security.Cryptography.RSACryptoServiceProvider($csp)
    $data = [System.Text.Encoding]::UTF8.GetBytes("test")
    $sig = $rsa.SignData($data, "SHA256")
    Write-Host "SUCCESS! Signature byte length: $($sig.Length)"
} catch {
    Write-Host "ERROR: $($_.Exception.Message)"
}
