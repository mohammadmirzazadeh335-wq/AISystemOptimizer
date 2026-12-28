#include "banana/hardware.hpp"

#include <algorithm>
#include <cstddef>
#include <functional>
#include <string>
#include <utility>
#include <vector>

#include "banana/fileio.hpp"
#include "banana/parsers.hpp"

namespace banana {

namespace {

constexpr const char* kSecureBootVariable =
    "/sys/firmware/efi/efivars/SecureBoot-8be4df61-93ca-11d2-aa0d-00e098032b8c";

// True when name is PREFIX followed by one or more digits only ("card0", not "card0-eDP-1").
bool is_indexed(const std::string& name, const std::string& prefix) {
    if (name.size() <= prefix.size() || name.compare(0, prefix.size(), prefix) != 0) return false;
    for (std::size_t i = prefix.size(); i < name.size(); ++i) {
        if (name[i] < '0' || name[i] > '9') return false;
    }
    return true;
}

bool has_prefix(const std::string& name, const std::string& prefix) {
    return name.compare(0, prefix.size(), prefix) == 0;
}

using Parser = std::function<Fact(const std::string&, const std::string&)>;

// Reads one file under root and parses it. Missing is NotDetected, unreadable is Error.
Fact read_with(const std::string& root, const std::string& path, const Parser& parse) {
    const fs::ReadResult result = fs::read_file(fs::join(root, path));
    switch (result.state) {
        case fs::ReadResult::State::Missing: return Fact::not_detected(path);
        case fs::ReadResult::State::Failed: return Fact::failed(path, result.error);
        case fs::ReadResult::State::Ok: return parse(result.data, path);
    }
    return Fact::failed(path, "unexpected read state");
}

Fact uevent_driver(const std::string& root, const std::string& uevent_path) {
    return read_with(root, uevent_path, [](const std::string& data, const std::string& source) {
        return parse::uevent_value(data, "DRIVER", source);
    });
}

// Visibility of a whole subsystem: Missing means the class directory is not there at all.
Fact class_fact(const fs::Listing& listing, const std::string& path, std::size_t count) {
    switch (listing.state) {
        case fs::Listing::State::Missing: return Fact::not_detected(path);
        case fs::Listing::State::Failed: return Fact::failed(path, listing.error);
        case fs::Listing::State::Ok: return Fact::detected(std::to_string(count), path);
    }
    return Fact::failed(path, "unexpected listing state");
}

std::vector<std::string> matching(const fs::Listing& listing, const std::string& prefix) {
    std::vector<std::string> out;
    for (const auto& name : listing.names) {
        if (is_indexed(name, prefix)) out.push_back(name);
    }
    return out;
}

std::string class_of_vendor(const Fact& vendor_id) {
    if (!vendor_id.is_detected()) return "unknown";
    const auto value = parse::hex16(vendor_id.value);
    return value ? parse::pci_vendor_class(*value) : "unknown";
}

void scan_cpu(const std::string& root, Hardware& hw) {
    const fs::ReadResult cpuinfo = fs::read_file(fs::join(root, "/proc/cpuinfo"));
    const std::string path = "/proc/cpuinfo";
    if (cpuinfo.state == fs::ReadResult::State::Ok) {
        const parse::CpuFacts facts = parse::parse_cpuinfo(cpuinfo.data, path);
        hw.cpu.vendor_id = facts.vendor_id;
        hw.cpu.model = facts.model;
        hw.cpu.virtualization_extension = facts.virtualization_extension;
        hw.cpu.hypervisor = facts.hypervisor;
    } else {
        const Fact missing = cpuinfo.state == fs::ReadResult::State::Missing
                                 ? Fact::not_detected(path)
                                 : Fact::failed(path, cpuinfo.error);
        hw.cpu.vendor_id = missing;
        hw.cpu.model = missing;
        hw.cpu.virtualization_extension = missing;
        hw.cpu.hypervisor = missing;
    }
    hw.cpu.vendor = hw.cpu.vendor_id.is_detected() ? parse::cpu_vendor_class(hw.cpu.vendor_id.value)
                                                   : "unknown";
}

void scan_firmware(const std::string& root, Hardware& hw) {
    const std::string efi = "/sys/firmware/efi";
    if (!fs::is_directory(fs::join(root, efi))) {
        hw.firmware.uefi = Fact::not_detected(efi);
        hw.firmware.secure_boot = Fact::not_detected(kSecureBootVariable);
        return;
    }
    hw.firmware.uefi = Fact::detected("yes", efi);
    const fs::ReadResult var = fs::read_file(fs::join(root, kSecureBootVariable));
    switch (var.state) {
        case fs::ReadResult::State::Missing:
            hw.firmware.secure_boot = Fact::failed(kSecureBootVariable, "SecureBoot variable not found");
            break;
        case fs::ReadResult::State::Failed:
            hw.firmware.secure_boot = Fact::failed(kSecureBootVariable, var.error);
            break;
        case fs::ReadResult::State::Ok:
            hw.firmware.secure_boot = parse::secure_boot_variable(var.data, kSecureBootVariable);
            break;
    }
}

void scan_display(const std::string& root, Hardware& hw) {
    hw.display.sys_vendor = read_with(root, "/sys/class/dmi/id/sys_vendor", parse::text_value);
    hw.display.product_name = read_with(root, "/sys/class/dmi/id/product_name", parse::text_value);
}

void scan_drm(const std::string& root, Hardware& hw) {
    const std::string cls = "/sys/class/drm";
    const fs::Listing listing = fs::list_directory(fs::join(root, cls));
    const std::vector<std::string> cards = matching(listing, "card");
    const std::vector<std::string> renders = matching(listing, "renderD");
    hw.drm_class = class_fact(listing, cls, cards.size());
    hw.render_nodes = class_fact(listing, cls, renders.size());

    for (const auto& card : cards) {
        Gpu gpu;
        gpu.id = card;
        const std::string device = cls + "/" + card + "/device";
        gpu.vendor_id = read_with(root, device + "/vendor", parse::pci_id);
        gpu.device_id = read_with(root, device + "/device", parse::pci_id);
        gpu.vendor = class_of_vendor(gpu.vendor_id);
        gpu.driver = uevent_driver(root, device + "/uevent");
        if (gpu.driver.status == Status::Error) {
            gpu.driver_class = "unknown";
        } else {
            gpu.driver_class = classify_driver(gpu.driver.is_detected() ? gpu.driver.value : "");
        }
        // Connectors are entries such as card0-eDP-1 that have a status file.
        for (const auto& name : listing.names) {
            if (!has_prefix(name, card + "-")) continue;
            Connector connector;
            connector.name = name.substr(card.size() + 1);
            connector.status = read_with(root, cls + "/" + name + "/status", parse::connector_status);
            gpu.connectors.push_back(connector);
        }
        hw.gpus.push_back(gpu);
    }
}

void scan_network(const std::string& root, Hardware& hw) {
    const std::string cls = "/sys/class/net";
    const fs::Listing listing = fs::list_directory(fs::join(root, cls));
    std::vector<std::string> interfaces;
    if (listing.state == fs::Listing::State::Ok) {
        for (const auto& name : listing.names) {
            if (name != "lo") interfaces.push_back(name);
        }
    }
    hw.net_class = class_fact(listing, cls, interfaces.size());
    for (const auto& name : interfaces) {
        // An interface is Wi-Fi when its "wireless" entry exists.
        if (fs::path_exists(fs::join(root, cls + "/" + name + "/wireless"))) {
            hw.wireless.push_back(WirelessInterface{name});
        }
    }
}

void scan_bluetooth(const std::string& root, Hardware& hw) {
    const std::string cls = "/sys/class/bluetooth";
    const fs::Listing listing = fs::list_directory(fs::join(root, cls));
    const std::vector<std::string> adapters = matching(listing, "hci");
    hw.bluetooth_class = class_fact(listing, cls, adapters.size());
    for (const auto& name : adapters) hw.bluetooth.push_back(BluetoothAdapter{name});
}

void scan_sound(const std::string& root, Hardware& hw) {
    const std::string cls = "/sys/class/sound";
    const fs::Listing listing = fs::list_directory(fs::join(root, cls));
    const std::vector<std::string> cards = matching(listing, "card");
    hw.sound_class = class_fact(listing, cls, cards.size());
    for (const auto& name : cards) {
        const std::string base = cls + "/" + name;
        AudioCard card;
        card.name = name;
        card.card_id = read_with(root, base + "/id", parse::text_value);
        card.driver = uevent_driver(root, base + "/device/uevent");
        hw.audio.push_back(card);
    }
}

void scan_storage(const std::string& root, Hardware& hw) {
    const std::string cls = "/sys/block";
    const fs::Listing listing = fs::list_directory(fs::join(root, cls));
    std::vector<std::string> disks;
    if (listing.state == fs::Listing::State::Ok) {
        // Skip virtual and removable-optical devices that are not storage the user owns.
        const char* skipped[] = {"loop", "ram", "zram", "sr", "dm-", "md", "rbd", "fd"};
        for (const auto& name : listing.names) {
            bool skip = false;
            for (const char* prefix : skipped) skip = skip || has_prefix(name, prefix);
            if (!skip) disks.push_back(name);
        }
    }
    hw.block_class = class_fact(listing, cls, disks.size());
    for (const auto& name : disks) {
        StorageDevice disk;
        disk.name = name;
        const std::string base = cls + "/" + name;
        disk.rotational = read_with(root, base + "/queue/rotational", parse::rotational);
        if (has_prefix(name, "nvme")) {
            // NVMe model strings live on the controller ("nvme0"), not the namespace ("nvme0n1").
            const auto n_pos = name.find('n', 4);
            const std::string controller = n_pos == std::string::npos ? name : name.substr(0, n_pos);
            disk.model = read_with(root, "/sys/class/nvme/" + controller + "/model", parse::text_value);
        } else {
            disk.model = read_with(root, base + "/device/model", parse::text_value);
        }
        hw.storage.push_back(disk);
    }
}

}  // namespace

std::string classify_driver(const std::string& driver) {
    if (driver.empty()) return "unbound";
    if (driver == "amdgpu" || driver == "radeon" || driver == "i915" || driver == "xe") return "mesa-supported";
    if (driver == "nvidia") return "nvidia-proprietary";
    if (driver == "nouveau") return "nouveau";
    return "other";
}

Hardware scan(const std::string& root) {
    Hardware hw;
    scan_cpu(root, hw);
    scan_firmware(root, hw);
    scan_display(root, hw);
    scan_drm(root, hw);
    scan_network(root, hw);
    scan_bluetooth(root, hw);
    scan_sound(root, hw);
    scan_storage(root, hw);
    return hw;
}

std::vector<std::pair<std::string, const Fact*>> labelled_facts(const Hardware& hw) {
    std::vector<std::pair<std::string, const Fact*>> out = {
        {"cpu.vendor_id", &hw.cpu.vendor_id},
        {"cpu.model", &hw.cpu.model},
        {"cpu.virtualization_extension", &hw.cpu.virtualization_extension},
        {"cpu.hypervisor", &hw.cpu.hypervisor},
        {"firmware.uefi", &hw.firmware.uefi},
        {"firmware.secure_boot", &hw.firmware.secure_boot},
        {"display.sys_vendor", &hw.display.sys_vendor},
        {"display.product_name", &hw.display.product_name},
        {"drm.class", &hw.drm_class},
        {"drm.render_nodes", &hw.render_nodes},
        {"net.class", &hw.net_class},
        {"bluetooth.class", &hw.bluetooth_class},
        {"sound.class", &hw.sound_class},
        {"block.class", &hw.block_class},
    };
    for (const auto& gpu : hw.gpus) {
        out.push_back({"gpu." + gpu.id + ".vendor_id", &gpu.vendor_id});
        out.push_back({"gpu." + gpu.id + ".device_id", &gpu.device_id});
        out.push_back({"gpu." + gpu.id + ".driver", &gpu.driver});
        for (const auto& connector : gpu.connectors) {
            out.push_back({"gpu." + gpu.id + ".connector." + connector.name, &connector.status});
        }
    }
    for (const auto& card : hw.audio) {
        out.push_back({"audio." + card.name + ".card_id", &card.card_id});
        out.push_back({"audio." + card.name + ".driver", &card.driver});
    }
    for (const auto& disk : hw.storage) {
        out.push_back({"storage." + disk.name + ".model", &disk.model});
        out.push_back({"storage." + disk.name + ".rotational", &disk.rotational});
    }
    return out;
}

std::vector<Attention> needs_attention(const Hardware& hw) {
    std::vector<Attention> items;
    for (const auto& [label, fact] : labelled_facts(hw)) {
        if (fact->status == Status::Error) {
            items.push_back({"read-error", label, fact->error + " (" + fact->source + ")"});
        }
    }
    for (const auto& gpu : hw.gpus) {
        if (gpu.vendor == "unknown" && gpu.vendor_id.is_detected()) {
            items.push_back({"unknown-gpu-vendor", gpu.id,
                             "PCI vendor " + gpu.vendor_id.value +
                                 " is not in the known list; the device is listed without a vendor name"});
        }
        if (gpu.driver_class == "unbound") {
            items.push_back({"gpu-without-driver", gpu.id, "no kernel driver is bound to this GPU"});
        }
    }
    if (hw.cpu.vendor == "unknown" && hw.cpu.vendor_id.is_detected()) {
        items.push_back({"unknown-cpu-vendor", "cpu", "CPU vendor_id " + hw.cpu.vendor_id.value +
                                                       " is not in the known list"});
    }
    return items;
}

}  // namespace banana
