// Hardware model and the read-only scanner that fills it.
//
// scan(root) reads the same paths the live system exposes (under root, if given). Each
// subsystem records whether it was visible at all: a missing /sys/class/drm is different from
// a machine with zero GPUs, and the rule engine treats them differently.
//
// The model never branches on vendor or model names. Vendors are normalised to a class
// ("amd", "intel", "nvidia", "unknown") from PCI IDs; everything else is a Fact.
#pragma once

#include <string>
#include <vector>

#include "banana/fact.hpp"

namespace banana {

struct Connector {
    std::string name;  // e.g. "eDP-1"
    Fact status;
};

struct Gpu {
    std::string id;           // "card0"
    Fact vendor_id;           // raw PCI vendor, e.g. "0x1002"
    std::string vendor;       // class: amd, intel, nvidia, unknown
    Fact device_id;           // raw PCI device, e.g. "0x1638"
    Fact driver;              // bound kernel driver from the uevent file
    std::string driver_class; // mesa-supported, nvidia-proprietary, nouveau, other, unbound
    std::vector<Connector> connectors;
};

struct WirelessInterface {
    std::string name;  // e.g. "wlan0"
};

struct BluetoothAdapter {
    std::string name;  // e.g. "hci0"
    // The adapter address is deliberately NOT read: it is personal data and not needed.
};

struct AudioCard {
    std::string name;  // e.g. "card0"
    Fact card_id;      // ALSA card id, e.g. "Generic"
    Fact driver;       // bound kernel driver
};

struct StorageDevice {
    std::string name;  // e.g. "nvme0n1", "sda"
    Fact model;
    Fact rotational;   // "yes" when rotating media
};

struct CpuSummary {
    Fact vendor_id;
    std::string vendor;  // class: amd, intel, unknown
    Fact model;
    Fact virtualization_extension;
    Fact hypervisor;
};

struct Firmware {
    Fact uefi;          // "yes" when /sys/firmware/efi exists
    Fact secure_boot;   // "enabled" or "disabled" from the EFI variable
};

struct DisplayOnly {
    // Shown in the report for bug reports. Never used in compatibility rules.
    Fact sys_vendor;
    Fact product_name;
};

struct Hardware {
    CpuSummary cpu;
    Firmware firmware;
    DisplayOnly display;
    std::vector<Gpu> gpus;
    Fact render_nodes;               // value: number of renderD* nodes
    std::vector<WirelessInterface> wireless;
    std::vector<BluetoothAdapter> bluetooth;
    std::vector<AudioCard> audio;
    std::vector<StorageDevice> storage;

    // Subsystem visibility. Detected value is the number of entries found.
    Fact drm_class;
    Fact net_class;
    Fact bluetooth_class;
    Fact sound_class;
    Fact block_class;
};

// Maps a kernel driver name to a driver class. Empty input means no driver is bound.
std::string classify_driver(const std::string& driver);

// Scans the system. An empty root means the live system; otherwise paths are read under root.
Hardware scan(const std::string& root = "");

struct Attention {
    std::string kind;     // read-error, unknown-gpu-vendor, gpu-without-driver, unknown-cpu-vendor
    std::string subject;  // which fact or device
    std::string message;  // plain-language explanation
};

// Items a person should look at: reads that failed, unknown vendors, GPUs with no driver.
// Unknown hardware is listed here instead of being given a guessed name.
std::vector<Attention> needs_attention(const Hardware& hw);

// Every fact in the model with a label, for reports and attention lists.
std::vector<std::pair<std::string, const Fact*>> labelled_facts(const Hardware& hw);

}  // namespace banana
