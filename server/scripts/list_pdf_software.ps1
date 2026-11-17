$paths = @(
    "HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*",
    "HKLM:\Software\Wow6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*",
    "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*"
)
Get-ItemProperty $paths -ErrorAction SilentlyContinue |
    Where-Object { $_.DisplayName -and ($_.DisplayName -match "PDF|Acrobat|Nitro|WD|ProxKey|eMudhra|Sign") } |
    Select-Object DisplayName, DisplayVersion, Publisher |
    Format-Table -AutoSize
