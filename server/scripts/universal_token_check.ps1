# Strict Physical USB Token Detector for Windows
# ONLY detects when the physical USB hardware token is actually plugged in
$detected = $false
$details = ""

# 1. Check physically present PnP hardware using Get-PnpDevice -PresentOnly
try {
    $devices = Get-PnpDevice -PresentOnly -ErrorAction SilentlyContinue | Where-Object {
        ($_.Status -eq "OK") -and (
            ($_.Class -eq "SmartCardReader") -or
            ($_.FriendlyName -match "Watchdata|PROXKey|WDIND USB CCID Key|ePass2003|mToken|SafeNet") -or
            ($_.InstanceId -match "VID_163C|VID_096E|VID_0529|VEN_WDIND")
        )
    }

    if ($devices -and $devices.Count -gt 0) {
        $detected = $true
        $reader = $devices | Where-Object { $_.FriendlyName -match "CCID|Key|Smartcard|PROXKey" } | Select-Object -First 1
        if ($reader) {
            $details = $reader.FriendlyName
        } else {
            $details = ($devices | Select-Object -ExpandProperty FriendlyName -First 1)
        }
    }
} catch {
    # Fallback to Win32_PnPEntity with strict status and presence check
    try {
        $pnp = Get-CimInstance Win32_PnPEntity -ErrorAction SilentlyContinue | Where-Object {
            ($_.Status -eq "OK") -and ($_.Present -eq $true) -and (
                ($_.PNPClass -eq "SmartCardReader") -or
                ($_.Name -match "Watchdata|WDIND USB CCID Key|PROXKey|ePass|mToken") -or
                ($_.DeviceID -match "VID_163C|VID_096E|VID_0529|VEN_WDIND")
            )
        }
        if ($pnp -and $pnp.Count -gt 0) {
            $detected = $true
            $details = ($pnp | Select-Object -ExpandProperty Name -First 1)
        }
    } catch {}
}

# NOTE: We do NOT fallback to Cert:\CurrentUser\My because Windows keeps
# cached certificate stubs even after the physical USB token is unplugged!
# Only physical PnP device presence confirms the token is plugged into the USB port.

[PSCustomObject]@{
    connected = $detected
    details = $details
} | ConvertTo-Json -Compress
