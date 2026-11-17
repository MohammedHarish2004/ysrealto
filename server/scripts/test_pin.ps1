Add-Type -AssemblyName System.Security

$thumbprint = "8B3BD7563F344E3157F24B06F77C354A1000A0BE"
$cert = Get-Item "Cert:\CurrentUser\My\$thumbprint"
$rsa = [System.Security.Cryptography.X509Certificates.RSACertificateExtensions]::GetRSAPrivateKey($cert)

Write-Host "KeyName: $($rsa.Key.KeyName)"
Write-Host "Provider: $($rsa.Key.Provider)"
Write-Host "KeyUsages: $($rsa.Key.KeyUsage)"
Write-Host "IsHardware: $($rsa.Key.IsMachineKey)"
Write-Host "IsEphemeral: $($rsa.Key.IsEphemeral)"
Write-Host "UI Policy: $($rsa.Key.UIPolicy)"
