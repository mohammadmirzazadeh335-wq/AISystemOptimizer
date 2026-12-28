#requires -Version 5.1
<#
.SYNOPSIS
  Plans, and optionally creates, the DISPOSABLE Bazzite KDE test VM on Windows with Hyper-V.

.DESCRIPTION
  Default is a dry run. It reads host facts (read-only), checks the plan, and prints the
  Hyper-V commands it would run. Nothing is created, enabled, installed, or started.

  -Run creates files and a VM, and only when every check passes. It never enables the
  Hyper-V feature, never changes firmware or BIOS settings, never reboots, and never touches
  physical disks or partitions. All disk files go into vm/state/ (git-ignored).

  -Start also starts the VM after creation. It is a separate switch on purpose.

  -SelfTest runs the planning logic with fixture host facts. It touches nothing on the host.

.PARAMETER Run
  Create the VM and its virtual disk. Without this switch the script changes nothing.

.PARAMETER Start
  Start the VM after creating it. Requires -Run.

.PARAMETER Iso
  Path to a Bazzite ISO file (.iso). Attached read-only as the first boot device.

.PARAMETER MemoryMB
  Guest RAM in MB. Allowed 2048-4096. Default comes from config/vm-windows.psd1 (3072).

.PARAMETER SelfTest
  Run the built-in checks on fixture data and exit.

.EXAMPLE
  .\create-vm.ps1                       # dry run: prints the plan
  .\create-vm.ps1 -Run -Iso C:\ISOs\bazzite-kde.iso
#>
[CmdletBinding()]
param(
    [switch]$Run,
    [switch]$Start,
    [string]$Iso = '',
    [int]$MemoryMB = 0,
    [switch]$SelfTest,
    [switch]$Help
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$HostDir  = $PSScriptRoot
$VmDir    = [System.IO.Path]::GetFullPath((Join-Path $HostDir '..'))
$StateDir = Join-Path $VmDir 'state'
$ConfigPath = Join-Path $VmDir 'config\vm-windows.psd1'

if ($Help) {
    Get-Help $MyInvocation.MyCommand.Path -Detailed
    exit 0
}

# ---------- pure functions (no host access; used by -SelfTest) ----------

function Test-DevicePath {
    param([string]$Path)
    return ($Path -match '^\\\\\.\\') -or ($Path -match '^\\\\\?\\') -or ($Path -match '(?i)PhysicalDrive')
}

function Test-PathInside {
    # True only when Path resolves to a location strictly inside Root.
    param([string]$Path, [string]$Root)
    if ([string]::IsNullOrWhiteSpace($Path)) { return $false }
    if (Test-DevicePath $Path) { return $false }
    $full = [System.IO.Path]::GetFullPath($Path)
    $rootFull = [System.IO.Path]::GetFullPath($Root).TrimEnd('\') + '\'
    return $full.StartsWith($rootFull, [System.StringComparison]::OrdinalIgnoreCase)
}

function New-Check {
    param([string]$Id, [string]$Status, [string]$Detail)
    # Status: pass | fail | unknown. Only 'fail' blocks a run.
    return [pscustomobject]@{ Id = $Id; Status = $Status; Detail = $Detail }
}

function Get-VmPlan {
    # Pure: turns facts + config + inputs into checks. Ready = no failing check.
    param(
        [hashtable]$Facts,
        [hashtable]$Config,
        [int]$Memory,
        [string]$StateRoot,
        [string]$IsoPath
    )
    $checks = New-Object System.Collections.ArrayList

    if ($Facts.HyperVPresent) {
        [void]$checks.Add((New-Check 'hyperv-present' 'pass' 'Hyper-V PowerShell module is available'))
    } else {
        [void]$checks.Add((New-Check 'hyperv-present' 'fail' 'Hyper-V is not enabled. This script will not enable it. Enable it yourself after approval, then reboot.'))
    }

    if ($Facts.HyperVPresent) {
        if ($Facts.SwitchPresent) {
            [void]$checks.Add((New-Check 'switch-present' 'pass' "Virtual switch '$($Config.SwitchName)' exists"))
        } else {
            [void]$checks.Add((New-Check 'switch-present' 'fail' "Virtual switch '$($Config.SwitchName)' not found"))
        }
    }

    if ($Facts.VirtFirmware -eq $true) {
        [void]$checks.Add((New-Check 'virt-firmware' 'pass' 'CPU virtualisation is enabled in firmware'))
    } elseif ($Facts.VirtFirmware -eq $false) {
        [void]$checks.Add((New-Check 'virt-firmware' 'fail' 'CPU virtualisation (AMD-V/SVM) is reported disabled in firmware. Do not change BIOS from this script.'))
    } else {
        [void]$checks.Add((New-Check 'virt-firmware' 'unknown' 'Windows does not report firmware virtualisation state while Hyper-V runs. Check in BIOS/UEFI and in Task Manager (Virtualization: Enabled).'))
    }

    if ($Memory -ge 2048 -and $Memory -le 4096) {
        [void]$checks.Add((New-Check 'memory-range' 'pass' "Guest RAM $Memory MB is inside 2048-4096 MB"))
    } else {
        [void]$checks.Add((New-Check 'memory-range' 'fail' "Guest RAM $Memory MB is outside 2048-4096 MB"))
    }

    $needed = $Memory + [int]$Config.MemoryReserveMB
    if ($Facts.FreeMB -ge $needed) {
        [void]$checks.Add((New-Check 'memory-free' 'pass' "Free host RAM $($Facts.FreeMB) MB is at least $needed MB ($Memory MB VM + $($Config.MemoryReserveMB) MB reserve)"))
    } else {
        [void]$checks.Add((New-Check 'memory-free' 'fail' "Free host RAM $($Facts.FreeMB) MB is below $needed MB ($Memory MB VM + $($Config.MemoryReserveMB) MB reserve). Close apps or use a smaller VM."))
    }

    if (Test-PathInside -Path (Join-Path $StateRoot 'disk.vhdx') -Root $StateRoot) {
        [void]$checks.Add((New-Check 'state-path' 'pass' "Disk and VM files go to $StateRoot"))
    } else {
        [void]$checks.Add((New-Check 'state-path' 'fail' 'State path is not inside vm/state'))
    }

    if ($IsoPath) {
        if (Test-DevicePath $IsoPath) {
            [void]$checks.Add((New-Check 'iso' 'fail' 'Refusing a device path as the ISO'))
        } elseif ($IsoPath -notmatch '(?i)\.iso$') {
            [void]$checks.Add((New-Check 'iso' 'fail' 'The ISO must be a file ending in .iso'))
        } elseif ($Facts.IsoExists) {
            [void]$checks.Add((New-Check 'iso' 'pass' "ISO found: $IsoPath"))
        } else {
            [void]$checks.Add((New-Check 'iso' 'fail' "ISO not found: $IsoPath"))
        }
    } else {
        [void]$checks.Add((New-Check 'iso' 'unknown' 'No ISO given. A first install needs -Iso.'))
    }

    if ($Facts.VmExists) {
        [void]$checks.Add((New-Check 'vm-name-free' 'fail' "A VM named '$($Config.VmName)' already exists. This script will not overwrite it."))
    } else {
        [void]$checks.Add((New-Check 'vm-name-free' 'pass' "No VM named '$($Config.VmName)' exists yet"))
    }

    $failing = @($checks | Where-Object { $_.Status -eq 'fail' }).Count
    return [pscustomobject]@{ Ready = ($failing -eq 0); Checks = @($checks) }
}

function Get-PlannedCommands {
    # Text only: the Hyper-V operations a run would perform, in order.
    param([hashtable]$Config, [int]$Memory, [string]$StateRoot, [string]$IsoPath)
    $disk = Join-Path $StateRoot 'disk.vhdx'
    $lines = @(
        "New-VHD -Path '$disk' -SizeBytes $($Config.DiskGB)GB -Dynamic   (only if the disk does not exist)",
        "New-VM -Name '$($Config.VmName)' -Generation 2 -MemoryStartupBytes $($Memory)MB -Path '$StateRoot' -VHDPath '$disk' -SwitchName '$($Config.SwitchName)'",
        "Set-VMMemory -VMName '$($Config.VmName)' -DynamicMemoryEnabled `$false",
        "Set-VMProcessor -VMName '$($Config.VmName)' -Count $($Config.Processors)",
        "Set-VMFirmware -VMName '$($Config.VmName)' -EnableSecureBoot On -SecureBootTemplate '$($Config.SecureBootTemplate)'"
    )
    if ($IsoPath) {
        $lines += "Add-VMDvdDrive -VMName '$($Config.VmName)' -Path '$IsoPath'"
        $lines += "Set-VMFirmware -VMName '$($Config.VmName)' -FirstBootDevice (dvd drive)"
    }
    return $lines
}

function Write-Plan {
    param($Plan)
    foreach ($c in $Plan.Checks) {
        $tag = switch ($c.Status) { 'pass' { '[PASS]   ' } 'fail' { '[FAIL]   ' } default { '[UNKNOWN]' } }
        Write-Host "$tag $($c.Id): $($c.Detail)"
    }
}

# ---------- host facts (read-only) ----------

function Get-HostFacts {
    param([hashtable]$Config)
    $os = Get-CimInstance -ClassName Win32_OperatingSystem
    $cpu = Get-CimInstance -ClassName Win32_Processor | Select-Object -First 1
    $vmCmd = Get-Command -Name Get-VM -ErrorAction SilentlyContinue
    $hyperV = [bool]$vmCmd
    $switchOk = $false
    $vmExists = $false
    if ($hyperV) {
        $sw = Get-VMSwitch -Name $Config.SwitchName -ErrorAction SilentlyContinue
        $switchOk = [bool]$sw
        $vm = Get-VM -Name $Config.VmName -ErrorAction SilentlyContinue
        $vmExists = [bool]$vm
    }
    $iso = $script:IsoArg
    return @{
        CpuName      = [string]$cpu.Name
        VirtFirmware = $cpu.VirtualizationFirmwareEnabled
        TotalMB      = [int]([math]::Floor($os.TotalVisibleMemorySize / 1024))
        FreeMB       = [int]([math]::Floor($os.FreePhysicalMemory / 1024))
        HyperVPresent = $hyperV
        SwitchPresent = $switchOk
        VmExists     = $vmExists
        IsoExists    = [bool]($iso -and (Test-Path -LiteralPath $iso -PathType Leaf))
    }
}

# ---------- actions (only reached with -Run) ----------

function Invoke-Create {
    param([hashtable]$Config, [int]$Memory, [string]$IsoPath)
    $disk = Join-Path $StateDir 'disk.vhdx'
    New-Item -ItemType Directory -Force -Path $StateDir | Out-Null
    if (-not (Test-Path -LiteralPath $disk)) {
        New-VHD -Path $disk -SizeBytes ([int64]$Config.DiskGB * 1GB) -Dynamic | Out-Null
    }
    New-VM -Name $Config.VmName -Generation 2 -MemoryStartupBytes ([int64]$Memory * 1MB) `
        -Path $StateDir -VHDPath $disk -SwitchName $Config.SwitchName | Out-Null
    Set-VMMemory -VMName $Config.VmName -DynamicMemoryEnabled $false
    Set-VMProcessor -VMName $Config.VmName -Count ([int]$Config.Processors)
    Set-VMFirmware -VMName $Config.VmName -EnableSecureBoot On -SecureBootTemplate $Config.SecureBootTemplate
    if ($IsoPath) {
        $dvd = Add-VMDvdDrive -VMName $Config.VmName -Path $IsoPath -PassThru
        Set-VMFirmware -VMName $Config.VmName -FirstBootDevice $dvd
    }
    Write-Host "Created VM '$($Config.VmName)' (not started). Files are in $StateDir"
}

# ---------- self test (fixtures only) ----------

function Invoke-SelfTest {
    $script:failures = 0
    $cfg = @{ VmName = 'test-vm'; SwitchName = 'Default Switch'; MemoryReserveMB = 1024; Processors = 2; DiskGB = 40; SecureBootTemplate = 'MicrosoftUEFICertificateAuthority' }
    $root = Join-Path ([System.IO.Path]::GetTempPath()) 'banana-selftest-state'

    function Assert-Eq($name, $actual, $expected) {
        if ($actual -eq $expected) { Write-Host "PASS $name" } else { Write-Host "FAIL $name (got '$actual', want '$expected')"; $script:failures++ }
    }

    $good = @{ HyperVPresent = $true; SwitchPresent = $true; VirtFirmware = $true; FreeMB = 6000; VmExists = $false; IsoExists = $true }
    Assert-Eq 'ready when all checks pass' (Get-VmPlan -Facts $good -Config $cfg -Memory 3072 -StateRoot $root -IsoPath 'C:\x\b.iso').Ready $true

    $lowMem = @{ HyperVPresent = $true; SwitchPresent = $true; VirtFirmware = $true; FreeMB = 3500; VmExists = $false; IsoExists = $true }
    Assert-Eq 'not ready when free RAM is below VM + reserve' (Get-VmPlan -Facts $lowMem -Config $cfg -Memory 3072 -StateRoot $root -IsoPath 'C:\x\b.iso').Ready $false

    $noHv = @{ HyperVPresent = $false; SwitchPresent = $false; VirtFirmware = $null; FreeMB = 6000; VmExists = $false; IsoExists = $false }
    Assert-Eq 'not ready when Hyper-V is absent (never enabled by script)' (Get-VmPlan -Facts $noHv -Config $cfg -Memory 3072 -StateRoot $root -IsoPath '').Ready $false

    $fwOff = @{ HyperVPresent = $true; SwitchPresent = $true; VirtFirmware = $false; FreeMB = 6000; VmExists = $false; IsoExists = $true }
    Assert-Eq 'not ready when firmware virtualisation is disabled' (Get-VmPlan -Facts $fwOff -Config $cfg -Memory 3072 -StateRoot $root -IsoPath 'C:\x\b.iso').Ready $false

    $fwUnknown = @{ HyperVPresent = $true; SwitchPresent = $true; VirtFirmware = $null; FreeMB = 6000; VmExists = $false; IsoExists = $true }
    Assert-Eq 'unknown firmware state is reported, not treated as pass' (Get-VmPlan -Facts $fwUnknown -Config $cfg -Memory 3072 -StateRoot $root -IsoPath 'C:\x\b.iso').Ready $true

    Assert-Eq 'memory above 4096 MB is refused' (Get-VmPlan -Facts $good -Config $cfg -Memory 8192 -StateRoot $root -IsoPath '').Ready $false
    Assert-Eq 'memory below 2048 MB is refused' (Get-VmPlan -Facts $good -Config $cfg -Memory 1024 -StateRoot $root -IsoPath '').Ready $false

    $exists = @{ HyperVPresent = $true; SwitchPresent = $true; VirtFirmware = $true; FreeMB = 6000; VmExists = $true; IsoExists = $false }
    Assert-Eq 'an existing VM with the same name is never overwritten' (Get-VmPlan -Facts $exists -Config $cfg -Memory 3072 -StateRoot $root -IsoPath '').Ready $false

    Assert-Eq 'missing ISO file is refused' (Get-VmPlan -Facts @{ HyperVPresent = $true; SwitchPresent = $true; VirtFirmware = $true; FreeMB = 6000; VmExists = $false; IsoExists = $false } -Config $cfg -Memory 3072 -StateRoot $root -IsoPath 'C:\x\b.iso').Ready $false
    Assert-Eq 'a physical drive as ISO is refused' (Get-VmPlan -Facts $good -Config $cfg -Memory 3072 -StateRoot $root -IsoPath '\\.\PhysicalDrive1').Ready $false
    Assert-Eq 'a non-.iso file is refused' (Get-VmPlan -Facts $good -Config $cfg -Memory 3072 -StateRoot $root -IsoPath 'C:\x\b.exe').Ready $false

    $inside = Join-Path $root 'sub\disk.vhdx'
    Assert-Eq 'a path inside the state directory is accepted' (Test-PathInside -Path $inside -Root $root) $true
    Assert-Eq 'a path that escapes with .. is rejected' (Test-PathInside -Path (Join-Path $root '..\outside.vhdx') -Root $root) $false
    Assert-Eq 'a sibling folder with the same prefix is rejected' (Test-PathInside -Path ($root + '-evil\disk.vhdx') -Root $root) $false
    Assert-Eq 'a physical drive path is rejected' (Test-PathInside -Path '\\.\C:' -Root $root) $false

    if ($script:failures -eq 0) { Write-Host 'SELF TEST PASSED'; exit 0 } else { Write-Host "SELF TEST FAILED: $script:failures"; exit 1 }
}

if ($SelfTest) { Invoke-SelfTest }

# ---------- main ----------

if ($Start -and -not $Run) {
    Write-Host 'Refusing: -Start needs -Run.'
    exit 64
}

$config = Import-PowerShellDataFile -Path $ConfigPath
if ($MemoryMB -eq 0) { $memory = [int]$config.MemoryMB } else { $memory = $MemoryMB }
$script:IsoArg = $Iso

if ($Iso -and (Test-DevicePath $Iso)) {
    Write-Host 'Refusing a device path as the ISO.'
    exit 64
}

$facts = Get-HostFacts -Config $config
$plan = Get-VmPlan -Facts $facts -Config $config -Memory $memory -StateRoot $StateDir -IsoPath $Iso

Write-Host "== Banana Bazzite KDE test VM (Windows / Hyper-V): $(if ($Run) { 'RUN' } else { 'dry run' })"
Write-Host "   host: $($facts.CpuName) | RAM total $($facts.TotalMB) MB, free $($facts.FreeMB) MB"
Write-Host "   guest: $memory MB RAM, $($config.Processors) vCPUs, $($config.DiskGB) GB dynamic disk, Gen 2, Secure Boot on"
Write-Host "   state directory (the only place this script writes): $StateDir"
Write-Host ''
Write-Plan $plan
Write-Host ''
Write-Host 'Planned Hyper-V operations (not run in a dry run):'
Get-PlannedCommands -Config $config -Memory $memory -StateRoot $StateDir -IsoPath $Iso | ForEach-Object { Write-Host "   $_" }
Write-Host ''

if (-not $plan.Ready) {
    Write-Host 'Plan is NOT ready. Fix the [FAIL] items. Nothing was changed.'
    if ($Run) { exit 2 } else { exit 0 }
}

if (-not $Run) {
    Write-Host 'Dry run complete. Nothing was created or started. Use -Run to create the VM.'
    exit 0
}

Invoke-Create -Config $config -Memory $memory -IsoPath $Iso
if ($Start) {
    Start-VM -Name $config.VmName
    Write-Host "Started '$($config.VmName)'. Verify the guest with vm/guest/verify-session.mjs."
}
exit 0
