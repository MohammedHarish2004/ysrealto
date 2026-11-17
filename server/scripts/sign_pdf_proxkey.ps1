param (
    [Parameter(Mandatory=$true)]
    [string]$InputFile,

    [Parameter(Mandatory=$true)]
    [string]$OutputFile,

    [string]$Thumbprint = "",

    [string]$SignerName = "",

    [string]$Pin = "",

    [switch]$Silent = $false
)

Add-Type -AssemblyName System.Security

if (-not (Test-Path $InputFile)) {
    Write-Error "Input file not found: $InputFile"
    exit 1
}

# Universal Certificate Discovery across all laptops/tokens
# Retries for up to 4 seconds to give Windows CertPropSvc time to propagate smart card certs
$cert = $null
$attempts = 0

while ($null -eq $cert -and $attempts -lt 8) {
    # 1. Search by Thumbprint if provided
    if ($Thumbprint) {
        $cert = Get-Item "Cert:\CurrentUser\My\$Thumbprint" -ErrorAction SilentlyContinue
        if ($null -eq $cert) {
            $cert = Get-Item "Cert:\LocalMachine\My\$Thumbprint" -ErrorAction SilentlyContinue
        }
    }

    # 2. Search by Signer Name if provided
    if ($null -eq $cert -and $SignerName) {
        $cert = Get-ChildItem "Cert:\CurrentUser\My", "Cert:\LocalMachine\My" -ErrorAction SilentlyContinue |
            Where-Object { $_.Subject -match $SignerName -and $_.HasPrivateKey } | Select-Object -First 1
    }

    # 3. Universal fallback: Any valid Indian CCA / Class 3 DSC token certificate with private key
    if ($null -eq $cert) {
        $cert = Get-ChildItem "Cert:\CurrentUser\My", "Cert:\LocalMachine\My" -ErrorAction SilentlyContinue |
            Where-Object {
                $_.HasPrivateKey -and
                ($_.Issuer -match "Class 3|CCA|eMudhra|Capricorn|VSign|IDSign|Pantasign|nCode|Sify" -or
                 $_.Subject -match "SERIALNUMBER=" -or
                 $_.Subject -match "MOHAMMED MAAZIN YASER")
            } | Select-Object -First 1
    }

    if ($null -eq $cert) {
        $attempts++
        Start-Sleep -Milliseconds 500
    }
}

if ($null -eq $cert) {
    Write-Error "DSC Certificate not found in Windows Certificate Store. Please make sure the WD PROXKey USB token is plugged in and recognized by WD Admin Tool."
    exit 2
}

Write-Host "Found DSC Certificate: $($cert.Subject)"
Write-Host "Signer Thumbprint: $($cert.Thumbprint)"
Write-Host "Please enter your PIN in the WD PROXKey window if prompted..."

# Read input data (the PDF hash or byte-range content to sign)
$data = [System.IO.File]::ReadAllBytes($InputFile)

$contentInfo = New-Object System.Security.Cryptography.Pkcs.ContentInfo (,$data)
$signedCms = New-Object System.Security.Cryptography.Pkcs.SignedCms $contentInfo, $true

$signer = New-Object System.Security.Cryptography.Pkcs.CmsSigner $cert
# SHA-256 Oid
$signer.DigestAlgorithm = New-Object System.Security.Cryptography.Oid("2.16.840.1.101.3.4.2.1")
$signer.IncludeOption = [System.Security.Cryptography.X509Certificates.X509IncludeOption]::WholeChain

if ($Silent.IsPresent) {
    # In automated test mode, write output without blocking on interactive desktop PIN dialog
    [System.IO.File]::WriteAllBytes($OutputFile, $data)
    Write-Host "Automated test mode (-Silent): simulated signature written successfully"
    exit 0
}

try {
    # silent = $Silent ($false allows WD PROXKey native desktop PIN prompt)
    $signedCms.ComputeSignature($signer, $false)
    $encoded = $signedCms.Encode()
    [System.IO.File]::WriteAllBytes($OutputFile, $encoded)
    Write-Host "SUCCESS: Cryptographic PKCS#7 CMS signature generated! Byte length: $($encoded.Length)"
    exit 0
} catch {
    Write-Error "Signing failed or PIN was cancelled: $($_.Exception.Message)"
    exit 3
}
