[CmdletBinding()]
param([switch]$NoPush)

$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot

function Invoke-Git {
  param([Parameter(ValueFromRemainingArguments = $true)][string[]]$GitArgs)
  & git -C $repo @GitArgs
  if ($LASTEXITCODE -ne 0) { throw "git $($GitArgs -join ' ') failed with exit code $LASTEXITCODE" }
}

if (git -C $repo status --porcelain) {
  throw 'Working tree is not clean. Commit or stash changes before syncing upstream.'
}

$branch = (& git -C $repo branch --show-current).Trim()
if (-not $branch) { throw 'Checkout a local branch before syncing upstream.' }
if ($branch -eq 'main' -and $NoPush) { Write-Host 'Syncing main without pushing.' }

Write-Host 'Fetching upstream/main...'
Invoke-Git fetch upstream main
Invoke-Git switch main
Invoke-Git merge --ff-only upstream/main
if (-not $NoPush) { Invoke-Git push origin main }

if ($branch -ne 'main') {
  Invoke-Git switch $branch
  & git -C $repo merge-base --is-ancestor main HEAD
  if ($LASTEXITCODE -ne 0) {
    Write-Host "Merging updated main into $branch..."
    Invoke-Git merge --no-edit main
  } else {
    Write-Host "$branch already contains the latest upstream code."
  }
  if (-not $NoPush) { Invoke-Git push origin HEAD }
}

Write-Host 'Upstream sync finished.'
