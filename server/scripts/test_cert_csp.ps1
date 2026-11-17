$cert = Get-Item "Cert:\CurrentUser\My\8B3BD7563F344E3157F24B06F77C354A1000A0BE"
Write-Host "Cert Subject: $($cert.Subject)"
Write-Host "Cert HasPrivateKey: $($cert.HasPrivateKey)"
if ($cert.PrivateKey -ne $null) {
    Write-Host "PrivateKey Type: $($cert.PrivateKey.GetType().FullName)"
    $cspParams = $cert.PrivateKey.CspKeyContainerInfo
    if ($cspParams -ne $null) {
        Write-Host "ProviderName: $($cspParams.ProviderName)"
        Write-Host "ProviderType: $($cspParams.ProviderType)"
        Write-Host "KeyContainerName: $($cspParams.KeyContainerName)"
        Write-Host "HardwareDevice: $($cspParams.HardwareDevice)"
        Write-Host "Removable: $($cspParams.Removable)"
    }
}
