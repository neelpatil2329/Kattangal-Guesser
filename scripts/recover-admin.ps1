$ErrorActionPreference='Stop'
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
$OutputEncoding=[System.Text.UTF8Encoding]::new($false)
Write-Host 'KattangalGuessr | Restore admin access'
Write-Host 'Creates a fresh profile. Previous stats remain in the old store.'
$name=Read-Host 'Original admin username'
$pass=Read-Host 'New unique password (15 to 128 characters)' -AsSecureString
$again=Read-Host 'Confirm password' -AsSecureString
try {
  $plain=[System.Net.NetworkCredential]::new('',$pass).Password
  if ($plain -cne [System.Net.NetworkCredential]::new('',$again).Password) {Write-Host 'Passwords did not match.'}
  else {
    $node=(Get-Command node -CommandType Application).Source
    @{name=$name.Trim();password=$plain} | ConvertTo-Json -Compress | & $node --env-file=.env.local scripts/recover-admin.cjs
  }
} finally {
  $plain=$null
  $pass.Dispose()
  $again.Dispose()
}
Read-Host 'Press Enter to close'
