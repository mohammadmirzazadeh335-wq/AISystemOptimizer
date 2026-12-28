#include <set>
#include <string>

#include "banana/hardware.hpp"
#include "fixture_path.hpp"
#include "testing.hpp"
#include "tempdir.hpp"

using namespace banana;

namespace {

bool has_attention(const std::vector<Attention>& items, const std::string& kind) {
    for (const auto& item : items) {
        if (item.kind == kind) return true;
    }
    return false;
}

}  // namespace

TEST_CASE("AMD fixture: CPU, GPU, connectors, Wi-Fi, Bluetooth, audio and storage") {
    const Hardware hw = scan(fixture("amd-amdgpu"));
    CHECK_EQ(hw.cpu.vendor, std::string("amd"));
    CHECK_EQ(hw.cpu.vendor_id.value, std::string("AuthenticAMD"));
    CHECK_EQ(hw.cpu.model.value, std::string("AMD Ryzen 5 5500U with Radeon Graphics"));
    CHECK_EQ(hw.cpu.virtualization_extension.value, std::string("yes"));
    CHECK_EQ(hw.cpu.hypervisor.value, std::string("no"));

    CHECK_EQ(hw.firmware.uefi.value, std::string("yes"));
    CHECK_EQ(hw.firmware.secure_boot.value, std::string("enabled"));

    CHECK_EQ(hw.gpus.size(), std::size_t{1});
    const Gpu& gpu = hw.gpus[0];
    CHECK_EQ(gpu.id, std::string("card0"));
    CHECK_EQ(gpu.vendor, std::string("amd"));
    CHECK_EQ(gpu.vendor_id.value, std::string("0x1002"));
    CHECK_EQ(gpu.device_id.value, std::string("0x1638"));
    CHECK_EQ(gpu.driver.value, std::string("amdgpu"));
    CHECK_EQ(gpu.driver_class, std::string("mesa-supported"));
    CHECK_EQ(gpu.connectors.size(), std::size_t{2});
    CHECK_EQ(gpu.connectors[0].name, std::string("HDMI-A-1"));
    CHECK_EQ(gpu.connectors[0].status.value, std::string("disconnected"));
    CHECK_EQ(gpu.connectors[1].name, std::string("eDP-1"));
    CHECK_EQ(gpu.connectors[1].status.value, std::string("connected"));

    CHECK_EQ(hw.render_nodes.value, std::string("1"));
    CHECK_EQ(hw.wireless.size(), std::size_t{1});
    CHECK_EQ(hw.wireless[0].name, std::string("wlan0"));
    CHECK_EQ(hw.bluetooth.size(), std::size_t{1});
    CHECK_EQ(hw.audio.size(), std::size_t{1});
    CHECK_EQ(hw.audio[0].card_id.value, std::string("Generic"));
    CHECK_EQ(hw.audio[0].driver.value, std::string("snd_hda_intel"));
    CHECK_EQ(hw.storage.size(), std::size_t{1});
    CHECK_EQ(hw.storage[0].name, std::string("nvme0n1"));
    CHECK_EQ(hw.storage[0].model.value, std::string("FIXTURE NVME 512G"));
    CHECK_EQ(hw.storage[0].rotational.value, std::string("no"));
    CHECK_EQ(hw.display.sys_vendor.value, std::string("Fixture Systems"));
}

TEST_CASE("AMD fixture reports no attention items: nothing is wrong, so nothing is listed") {
    const Hardware hw = scan(fixture("amd-amdgpu"));
    CHECK(needs_attention(hw).empty());
}

TEST_CASE("Intel fixture: Intel CPU and i915 class, SecureBoot off, rotating disk") {
    const Hardware hw = scan(fixture("intel-i915"));
    CHECK_EQ(hw.cpu.vendor, std::string("intel"));
    CHECK_EQ(hw.cpu.virtualization_extension.value, std::string("yes"));
    CHECK_EQ(hw.firmware.secure_boot.value, std::string("disabled"));
    CHECK_EQ(hw.gpus.size(), std::size_t{1});
    CHECK_EQ(hw.gpus[0].vendor, std::string("intel"));
    CHECK_EQ(hw.gpus[0].driver.value, std::string("i915"));
    CHECK_EQ(hw.gpus[0].driver_class, std::string("mesa-supported"));
    CHECK_EQ(hw.audio.size(), std::size_t{1});
    CHECK_EQ(hw.audio[0].name, std::string("card1"));
    CHECK_EQ(hw.storage[0].name, std::string("sda"));
    CHECK_EQ(hw.storage[0].rotational.value, std::string("yes"));
    CHECK_EQ(hw.storage[0].model.value, std::string("FIXTURE HDD 1T"));
}

TEST_CASE("hybrid fixture: AMD and NVIDIA GPUs, no Wi-Fi interface, no Bluetooth class") {
    const Hardware hw = scan(fixture("nvidia-hybrid"));
    CHECK_EQ(hw.gpus.size(), std::size_t{2});
    CHECK_EQ(hw.gpus[0].vendor, std::string("amd"));
    CHECK_EQ(hw.gpus[1].vendor, std::string("nvidia"));
    CHECK_EQ(hw.gpus[1].driver_class, std::string("nvidia-proprietary"));
    CHECK(hw.wireless.empty());
    CHECK_EQ(hw.net_class.value, std::string("0"));  // only lo, which is not counted
    CHECK(hw.bluetooth_class.status == Status::NotDetected);  // class directory absent
}

TEST_CASE("legacy fixture: no EFI directory, no virtualization flag, nouveau driver") {
    const Hardware hw = scan(fixture("legacy-nouveau"));
    CHECK(hw.firmware.uefi.status == Status::NotDetected);
    CHECK(hw.firmware.secure_boot.status == Status::NotDetected);
    CHECK_EQ(hw.cpu.virtualization_extension.value, std::string("no"));
    CHECK_EQ(hw.gpus[0].driver_class, std::string("nouveau"));
    CHECK_EQ(hw.gpus[0].connectors[0].name, std::string("LVDS-1"));
}

TEST_CASE("unknown fixture: unknown vendors, unbound and unrecognised drivers, read errors") {
    const Hardware hw = scan(fixture("unknown-hardware"));
    CHECK_EQ(hw.cpu.vendor, std::string("unknown"));
    CHECK_EQ(hw.cpu.vendor_id.value, std::string("HypotheticalVendor"));
    CHECK_EQ(hw.gpus.size(), std::size_t{2});
    CHECK_EQ(hw.gpus[0].vendor, std::string("unknown"));
    CHECK_EQ(hw.gpus[0].vendor_id.value, std::string("0xdead"));
    CHECK(hw.gpus[0].driver.status == Status::NotDetected);
    CHECK_EQ(hw.gpus[0].driver_class, std::string("unbound"));
    CHECK(hw.gpus[1].vendor_id.status == Status::Error);
    CHECK_EQ(hw.gpus[1].vendor, std::string("unknown"));
    CHECK_EQ(hw.gpus[1].driver_class, std::string("other"));

    const auto items = needs_attention(hw);
    CHECK(has_attention(items, "read-error"));
    CHECK(has_attention(items, "unknown-gpu-vendor"));
    CHECK(has_attention(items, "gpu-without-driver"));
    CHECK(has_attention(items, "unknown-cpu-vendor"));
}

TEST_CASE("malformed fixture: bad flags, short EFI variable and odd rotational value are Errors") {
    const Hardware hw = scan(fixture("malformed-sysfs"));
    CHECK(hw.cpu.virtualization_extension.status == Status::Error);
    CHECK(hw.cpu.model.status == Status::NotDetected);
    CHECK(hw.firmware.secure_boot.status == Status::Error);
    CHECK(hw.storage[0].rotational.status == Status::Error);
    CHECK(hw.storage[0].model.is_detected());
    const auto items = needs_attention(hw);
    CHECK(has_attention(items, "read-error"));
    CHECK(!has_attention(items, "unknown-gpu-vendor"));  // Intel is a known vendor
}

TEST_CASE("empty root: nothing visible, so every subsystem is NotDetected and nothing is invented") {
    bt::TempDir dir;
    const Hardware hw = scan(dir.path());
    CHECK(hw.cpu.vendor_id.status == Status::NotDetected);
    CHECK(hw.cpu.vendor == "unknown");
    CHECK(hw.drm_class.status == Status::NotDetected);
    CHECK(hw.net_class.status == Status::NotDetected);
    CHECK(hw.gpus.empty());
    CHECK(hw.storage.empty());
    CHECK(needs_attention(hw).empty());
}

TEST_CASE("visible but empty DRM class is zero GPUs, which differs from a missing class") {
    bt::TempDir dir;
    dir.mkdir("sys/class/drm");
    const Hardware hw = scan(dir.path());
    CHECK(hw.drm_class.is_detected());
    CHECK_EQ(hw.drm_class.value, std::string("0"));
    CHECK(hw.gpus.empty());
    CHECK_EQ(hw.render_nodes.value, std::string("0"));
}

TEST_CASE("labelled_facts covers every scanned fact with a unique label") {
    const Hardware hw = scan(fixture("amd-amdgpu"));
    const auto facts = labelled_facts(hw);
    std::set<std::string> labels;
    for (const auto& [label, fact] : facts) {
        CHECK(fact != nullptr);
        labels.insert(label);
    }
    CHECK_EQ(labels.size(), facts.size());
}
