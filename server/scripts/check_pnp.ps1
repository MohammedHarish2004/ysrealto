Get-PnpDevice | Where-Object { $_.FriendlyName -match 'Watchdata|CCID|ProxKey' } | Select-Object FriendlyName, Status, Present
