// Pure parsers: text (or bytes) in, Fact out. No file access, so they are tested with strings.
//
// Each parser documents the sysfs or procfs format it expects. Input that does not match
// that format is an Error, never a guess.
#pragma once

#include <cstdint>
#include <optional>
#include <string>

#include "banana/fact.hpp"

namespace banana::parse {

std::string trim(const std::string& text);

// "0x1002\n" -> 0x1002. Only the sysfs hexadecimal form with a 0x prefix is accepted.
std::optional<std::uint32_t> hex16(const std::string& text);

// PCI vendor ID to a vendor class: "amd", "intel", "nvidia", or "unknown".
// Unknown IDs are reported as "unknown", not guessed from the name.
std::string pci_vendor_class(std::uint32_t vendor_id);

// /proc/cpuinfo "vendor_id" value to a class: "amd", "intel", or "unknown".
std::string cpu_vendor_class(const std::string& vendor_id);

struct CpuFacts {
    Fact vendor_id;                 // raw vendor_id, e.g. "AuthenticAMD"
    Fact model;                     // "model name"
    Fact virtualization_extension;  // "yes" when the flags contain svm or vmx
    Fact hypervisor;                // "yes" when the flags contain hypervisor
};

// First processor block of /proc/cpuinfo. Flags are space-separated after "flags\t:".
CpuFacts parse_cpuinfo(const std::string& text, const std::string& source);

// A PCI vendor file ("0x1002\n"): Detected with the raw hex value, or Error.
Fact pci_id(const std::string& text, const std::string& source);

// Value of KEY= in a sysfs uevent file (for example DRIVER=amdgpu). Missing key: NotDetected.
Fact uevent_value(const std::string& text, const std::string& key, const std::string& source);

// /sys/class/drm/cardN-NAME/status: "connected", "disconnected", or "unknown".
Fact connector_status(const std::string& text, const std::string& source);

// /sys/block/NAME/queue/rotational: "0" or "1". Value: "yes" (rotating) or "no".
Fact rotational(const std::string& text, const std::string& source);

// Trimmed single-line text (for example /sys/block/sda/device/model). Empty: NotDetected.
Fact text_value(const std::string& text, const std::string& source);

// EFI variable SecureBoot-8be4df61-93ca-11d2-aa0d-00e098032b8c. The file is 4 attribute bytes
// followed by one value byte (0 disabled, 1 enabled). Any other length or value is an Error.
Fact secure_boot_variable(const std::string& bytes, const std::string& source);

}  // namespace banana::parse
