[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)][string]$Workspace,
  [string]$CodexPath
)
$ErrorActionPreference = 'Stop'
if (-not $CodexPath) {
  $tool = Get-Command codex.exe -ErrorAction SilentlyContinue
  if ($tool) { $CodexPath = $tool.Source }
  if (-not $CodexPath) {
    $command = Get-Command codex.cmd -ErrorAction SilentlyContinue
    if ($command) { $CodexPath = $command.Source }
  }
  if (-not $CodexPath -and (Get-Command Get-AppxPackage -ErrorAction SilentlyContinue)) {
    $app = Get-AppxPackage -Name OpenAI.Codex | Select-Object -First 1
    if ($app) { $CodexPath = Join-Path $app.InstallLocation 'app\resources\codex.exe' }
  }
}
if (-not $CodexPath -or -not (Test-Path -LiteralPath $CodexPath -PathType Leaf)) {
  throw 'Codex CLI not found. Supply -CodexPath with the full path to codex.exe.'
}
$NodePath = (Get-Command node.exe -ErrorAction Stop).Source
& $NodePath -e 'process.exit(parseInt(process.versions.node,10) >= 20 ? 0 : 1)'
if ($LASTEXITCODE -ne 0) { throw 'Node.js 20+ is required.' }
$project = (Resolve-Path -LiteralPath $Workspace -ErrorAction Stop).ProviderPath
$source = Join-Path $PSScriptRoot '.scratch\local'
& $NodePath (Join-Path $PSScriptRoot 'scripts\configure.mjs') $project
if ($LASTEXITCODE -ne 0) { throw 'Local configuration failed.' }
& $CodexPath plugin marketplace add $source
if ($LASTEXITCODE -ne 0) { throw 'Marketplace registration failed.' }
& $CodexPath plugin add dwguard-gpt-hmos@dwguard-local --json
if ($LASTEXITCODE -ne 0) { throw 'Plugin installation failed.' }
$services = & $CodexPath mcp list --json | ConvertFrom-Json
$service = $services | Where-Object { $_.name -eq 'dwguard-hmos' -and $_.enabled -and $_.transport.args -contains $project }
if (-not $service) { throw 'Could not verify the workspace binding. Check for an older installation of DwGuard.' }
Write-Host "DwGuard ready for $project. Open a fresh local chat in the desktop app."
