#requires -Version 5.1
<#
.SYNOPSIS
  Downloads the official Bazzite ISO for the Banana OS test VM and verifies its SHA-256.

.DESCRIPTION
  Default: prints the download link, the checksum link, the destination and the space needed.
  Changes nothing.

  -Download: fetches the official SHA-256 checksum FIRST. If no checksum can be read, the ISO
  is not downloaded. Then it downloads to a .part file, verifies the hash, and only then moves
  the file into place. A file whose hash does not match is deleted.

  Only https://download.bazzite.gg is accepted. Files go to vm/state/iso (git-ignored) unless
  -Destination is given. Nothing is installed, and the Bazzite image is not written to any disk.

.PARAMETER Download
  Actually download the ISO. Without this switch the script only prints the plan.

.PARAMETER Destination
  Folder for the ISO. Default: vm/state/iso.

.PARAMETER ExpectedSha256
  Optional. SHA-256 you copied from the official download page. Used if the checksum file
  cannot be read. It must still match the downloaded file.

.EXAMPLE
  .\get-bazzite-iso.ps1              # plan only
  .\get-bazzite-iso.ps1 -Download    # download, verify, keep
#>
[CmdletBinding()]
param(
    [switch]$Download,
    [string]$Destination = '',
    [string]$ExpectedSha256 = '',
    [switch]$Help
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

if ($Help) {
    Get-Help $MyInvocation.MyCommand.Path -Detailed
    exit 0
}

$AllowedHost = 'download.bazzite.gg'
# KDE Plasma desktop image for AMD and Intel graphics (non-NVIDIA). Verified against official
# sources (see docs/BAZZITE_ISO_SOURCES.md):
#   - ublue-os/bazzite build.py: image "bazzite" (kinoite base, KDE, nvidia-free)
#   - ublue-os/bazzite .github/workflows/build_iso.yml: ISO name "<image>-<tag>-live-amd64.iso",
#     tag "stable" on the main branch; checksum made with `sha256sum <iso> > <iso>-CHECKSUM`
#   - https://download.bazzite.gg/bazzite-stable-live-amd64.iso-CHECKSUM returns
#     "<sha256 hex>  bazzite-stable-live-amd64.iso" (checked from the sandbox)
# The ISO file itself was NOT downloaded during verification.
$Image = @{
    FileName    = 'bazzite-stable-live-amd64.iso'
    Url         = 'https://download.bazzite.gg/bazzite-stable-live-amd64.iso'
    ChecksumUrl = 'https://download.bazzite.gg/bazzite-stable-live-amd64.iso-CHECKSUM'
    MinFreeGB   = 9
}

$VmDir = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
if ([string]::IsNullOrWhiteSpace($Destination)) {
    $Destination = Join-Path $VmDir 'state\iso'
}
$Destination = [System.IO.Path]::GetFullPath($Destination)
$IsoPath = Join-Path $Destination $Image.FileName
$PartPath = $IsoPath + '.part'

# ---------- pure helpers ----------

function Test-AllowedUrl {
    param([string]$Url)
    $u = [Uri]$Url
    return ($u.Scheme -eq 'https') -and ($u.Host -eq $AllowedHost)
}

function Get-ChecksumFromText {
    # Accepts "<hash>  <filename>" lines (sha256sum format) or a bare hash.
    param([string]$Text, [string]$FileName)
    $trimmed = $Text.Trim()
    if ($trimmed -match '^[0-9a-fA-F]{64}$') { return $trimmed.ToLowerInvariant() }
    foreach ($line in ($Text -split "`r?`n")) {
        if ($line.Contains($FileName) -and $line -match '([0-9a-fA-F]{64})') {
            return $matches[1].ToLowerInvariant()
        }
    }
    return $null
}

function Get-FreeGB {
    param([string]$Path)
    $root = [System.IO.Path]::GetPathRoot($Path)
    try {
        return [math]::Floor((New-Object System.IO.DriveInfo $root).AvailableFreeSpace / 1GB)
    } catch {
        return $null
    }
}

# ---------- plan ----------

Write-Host '== Bazzite ISO for the Banana OS test VM (KDE Plasma, AMD/Intel)'
Write-Host "   ISO:       $($Image.Url)"
Write-Host "   checksum:  $($Image.ChecksumUrl)"
Write-Host "   save to:   $IsoPath"
Write-Host "   needs:     at least $($Image.MinFreeGB) GB free on that drive (ISO size not confirmed from an official source)"
Write-Host ''

if (-not $Download) {
    Write-Host 'Plan only. Nothing was downloaded. Run with -Download to fetch and verify.'
    exit 0
}

# ---------- download (only with -Download) ----------

if (-not (Test-AllowedUrl $Image.Url) -or -not (Test-AllowedUrl $Image.ChecksumUrl)) {
    Write-Host "Refusing: links must be https://$AllowedHost"
    exit 64
}

New-Item -ItemType Directory -Force -Path $Destination | Out-Null

$free = Get-FreeGB -Path $Destination
if ($null -ne $free -and $free -lt $Image.MinFreeGB) {
    Write-Host "Not enough free space on the drive: $free GB free, need $($Image.MinFreeGB) GB. Nothing downloaded."
    exit 2
}

# 1. Official checksum first. No checksum, no ISO download.
$expected = $null
try {
    $sumResponse = Invoke-WebRequest -Uri $Image.ChecksumUrl -UseBasicParsing
    $expected = Get-ChecksumFromText -Text ([string]$sumResponse.Content) -FileName $Image.FileName
} catch {
    Write-Host "Could not read the official checksum: $($_.Exception.Message)"
}
if (-not $expected -and $ExpectedSha256) {
    if ($ExpectedSha256 -match '^[0-9a-fA-F]{64}$') {
        $expected = $ExpectedSha256.ToLowerInvariant()
        Write-Host 'Using the SHA-256 you supplied with -ExpectedSha256.'
    } else {
        Write-Host '-ExpectedSha256 is not a valid SHA-256 value.'
        exit 64
    }
}
if (-not $expected) {
    Write-Host 'No checksum available. Refusing to download the ISO without one.'
    Write-Host 'Copy the SHA-256 for the same image from bazzite.gg and run again with -ExpectedSha256 <hash>.'
    exit 3
}
Write-Host "Official SHA-256: $expected"

# 2. Existing file that already matches: keep it.
if (Test-Path -LiteralPath $IsoPath) {
    $have = (Get-FileHash -LiteralPath $IsoPath -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($have -eq $expected) {
        Write-Host "Already present and VERIFIED: $IsoPath"
        exit 0
    }
    # Never delete: the file may be a download the owner wants to keep. Move it aside with a
    # timestamp so the new download can take its name without losing anything.
    $aside = "$IsoPath.not-verified-$(Get-Date -Format yyyyMMddHHmmss).bak"
    Write-Host 'A file with this name exists but its hash does not match.'
    Write-Host "It is MOVED (not deleted) to: $aside"
    Move-Item -LiteralPath $IsoPath -Destination $aside
}

# 3. Download to .part, verify, then move into place.
if (Test-Path -LiteralPath $PartPath) { Remove-Item -LiteralPath $PartPath -Force }
Write-Host 'Downloading (this can take a long time)...'
Invoke-WebRequest -Uri $Image.Url -OutFile $PartPath -UseBasicParsing

$got = (Get-FileHash -LiteralPath $PartPath -Algorithm SHA256).Hash.ToLowerInvariant()
if ($got -ne $expected) {
    Remove-Item -LiteralPath $PartPath -Force
    Write-Host "NOT VERIFIED: hash mismatch (got $got). The partial file was deleted. Try again."
    exit 4
}

Move-Item -LiteralPath $PartPath -Destination $IsoPath -Force
Write-Host "VERIFIED: $IsoPath"
Write-Host "SHA-256:  $got"
Write-Host 'Next: .\create-vm.ps1 -Iso <this file>   (dry run first; creating the VM needs -Run)'
exit 0
