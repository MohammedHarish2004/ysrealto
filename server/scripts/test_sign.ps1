Add-Type -AssemblyName System.Security
$thumbprint = "8B3BD7563F344E3157F24B06F77C354A1000A0BE"
$cert = Get-Item "Cert:\CurrentUser\My\$thumbprint"
Write-Host "Found cert: $($cert.Subject)"
Write-Host "Has private key: $($cert.HasPrivateKey)"

$data = [System.Text.Encoding]::UTF8.GetBytes("test data to sign")
$contentInfo = New-Object System.Security.Cryptography.Pkcs.ContentInfo (,$data)
$signedCms = New-Object System.Security.Cryptography.Pkcs.SignedCms $contentInfo, $true
$signer = New-Object System.Security.Cryptography.Pkcs.CmsSigner $cert

try {
    Write-Host "Computing signature..."
    $signedCms.ComputeSignature($signer, $false)
    $encoded = $signedCms.Encode()
    Write-Host "SUCCESS! Signature bytes length: $($encoded.Length)"
} catch {
    Write-Host "ERROR: $($_.Exception.Message)"
    Write-Host "$($_.Exception.ToString())"
}
