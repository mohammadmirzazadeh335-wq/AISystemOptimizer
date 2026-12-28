# Windows (Hyper-V) settings for the disposable Bazzite KDE test VM (Stage 3.1).
# Read by vm/host/create-vm.ps1. Values are conservative for an 8 GB host.
@{
    VmName             = 'banana-bazzite-kde'
    MemoryMB           = 3072   # guest RAM. Allowed range 2048-4096 (see create-vm.ps1)
    MemoryReserveMB    = 1024   # host memory that must stay free after the VM starts
    Processors         = 2      # guest vCPUs
    DiskGB             = 40     # dynamic VHDX, created only inside vm/state
    SwitchName         = 'Default Switch'   # Hyper-V NAT switch; no bridge to the LAN
    SecureBootTemplate = 'MicrosoftUEFICertificateAuthority'   # for Linux guests (Microsoft guidance)
}
