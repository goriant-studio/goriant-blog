# Gets a non-expiring Facebook Page access token and stores it as GitHub secrets
# FB_PAGE_ID / FB_PAGE_TOKEN (used by scripts/post-facebook.mjs). Secrets are typed hidden
# and never printed.
#
#   powershell -ExecutionPolicy Bypass -File scripts/fb-page-token.ps1

$ErrorActionPreference = 'Stop'
$graph = 'https://graph.facebook.com/v23.0'

function Read-Secret([string]$prompt) {
  $s = Read-Host -Prompt $prompt -AsSecureString
  $p = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)
  try { [Runtime.InteropServices.Marshal]::PtrToStringBSTR($p).Trim() } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($p) }
}

Write-Host 'App ID + App Secret: developers.facebook.com > your app > App settings > Basic'
Write-Host 'User token: developers.facebook.com/tools/explorer (pages_show_list, pages_read_engagement, pages_manage_posts)'
$appId = (Read-Host -Prompt 'App ID').Trim()
$appSecret = Read-Secret 'App Secret (hidden)'
$shortToken = Read-Secret 'User token EAA... (hidden)'

try {
  $q = "grant_type=fb_exchange_token&client_id=$([uri]::EscapeDataString($appId))&client_secret=$([uri]::EscapeDataString($appSecret))&fb_exchange_token=$([uri]::EscapeDataString($shortToken))"
  $long = (Invoke-RestMethod "$graph/oauth/access_token?$q").access_token
  $pages = @((Invoke-RestMethod "$graph/me/accounts?fields=id,name,access_token&access_token=$([uri]::EscapeDataString($long))").data)
} catch {
  Write-Host "Facebook error: $($_.ErrorDetails.Message)" -ForegroundColor Red
  exit 1
}

if (-not $pages.Count) {
  Write-Host 'No Pages found. Regenerate the user token and tick your Page when Facebook asks which Pages to allow.' -ForegroundColor Red
  exit 1
}

for ($i = 0; $i -lt $pages.Count; $i++) { Write-Host "[$i] $($pages[$i].name) ($($pages[$i].id))" }
$pick = 0
if ($pages.Count -gt 1) { $pick = [int](Read-Host -Prompt 'Page number') }
$page = $pages[$pick]

$debug = Invoke-RestMethod "$graph/debug_token?input_token=$([uri]::EscapeDataString($page.access_token))&access_token=$([uri]::EscapeDataString("$appId|$appSecret"))"
$expires = if ($debug.data.expires_at -eq 0) { 'never' } else { [DateTimeOffset]::FromUnixTimeSeconds($debug.data.expires_at).ToString('u') }
Write-Host "Page token for '$($page.name)' expires: $expires"

gh secret set FB_PAGE_ID --body $page.id
gh secret set FB_PAGE_TOKEN --body $page.access_token
Write-Host 'Done: FB_PAGE_ID and FB_PAGE_TOKEN saved to GitHub secrets.' -ForegroundColor Green
