#include "banana/rules.hpp"

#include <algorithm>
#include <cstdlib>
#include <set>
#include <sstream>

namespace banana::rules {

namespace {

// Comma-separated set of unique, sorted tokens.
std::string join_set(std::set<std::string> items) {
    std::string out;
    for (const auto& item : items) {
        if (!out.empty()) out += ',';
        out += item;
    }
    return out;
}

std::vector<std::string> split_set(const std::string& value) {
    std::vector<std::string> out;
    std::istringstream in(value);
    std::string token;
    while (std::getline(in, token, ',')) {
        if (!token.empty()) out.push_back(token);
    }
    return out;
}

// Visibility of a subsystem: a visible class with entries gives a count; a missing class is Unknown.
Fact count_from(const Fact& visibility, std::size_t count) {
    if (visibility.is_detected()) return Fact::detected(std::to_string(count), visibility.source);
    return visibility;  // NotDetected or Error: the count is unknown
}

Fact yes_or_unknown(const Fact& visibility) {
    if (visibility.is_detected()) return Fact::detected("yes", visibility.source);
    return visibility;
}

Fact driver_set(const Hardware& hw) {
    if (!hw.drm_class.is_detected()) return hw.drm_class;
    std::set<std::string> classes;
    for (const auto& gpu : hw.gpus) {
        if (gpu.driver.status == Status::Error) return Fact::failed(gpu.driver.source, gpu.driver.error);
        classes.insert(gpu.driver_class);
    }
    return Fact::detected(join_set(classes), "drm");
}

Fact vendor_set(const Hardware& hw) {
    if (!hw.drm_class.is_detected()) return hw.drm_class;
    std::set<std::string> classes;
    for (const auto& gpu : hw.gpus) classes.insert(gpu.vendor);
    return Fact::detected(join_set(classes), "drm");
}

Condition eq(const std::string& key, const std::string& operand) {
    return Condition{key, Op::Equals, operand, 0};
}
Condition has(const std::string& key, const std::string& operand) {
    return Condition{key, Op::Contains, operand, 0};
}
Condition at_least(const std::string& key, long n) {
    return Condition{key, Op::AtLeast, "", n};
}

}  // namespace

const char* state_name(State state) {
    switch (state) {
        case State::Available: return "available";
        case State::Limited: return "limited";
        case State::Unavailable: return "unavailable";
        case State::Unknown: return "unknown";
    }
    return "unknown";
}

FlatFacts flatten(const Hardware& hw) {
    FlatFacts f;
    // Vendor class is derived from the raw vendor_id; a missing or failed read stays Unknown.
    f["cpu.vendor"] = hw.cpu.vendor_id.is_detected()
                          ? Fact::detected(hw.cpu.vendor, hw.cpu.vendor_id.source)
                          : hw.cpu.vendor_id;
    f["cpu.virtualization"] = hw.cpu.virtualization_extension;
    // The EFI directory is the canonical UEFI test. Its absence means legacy BIOS only when sysfs
    // itself is present; with no sysfs at all the answer is unknown, not "legacy".
    const bool sysfs_present = hw.drm_class.is_detected() || hw.net_class.is_detected() ||
                               hw.block_class.is_detected() || hw.sound_class.is_detected();
    if (hw.firmware.uefi.status == Status::Error) {
        f["firmware.uefi"] = hw.firmware.uefi;
    } else if (hw.firmware.uefi.is_detected()) {
        f["firmware.uefi"] = Fact::detected("yes", hw.firmware.uefi.source);
    } else if (sysfs_present) {
        f["firmware.uefi"] = Fact::detected("no", hw.firmware.uefi.source);
    } else {
        f["firmware.uefi"] = hw.firmware.uefi;  // NotDetected: unknown without sysfs
    }
    f["drm.visible"] = yes_or_unknown(hw.drm_class);
    f["gpu.count"] = count_from(hw.drm_class, hw.gpus.size());
    f["gpu.driver_classes"] = driver_set(hw);
    f["gpu.vendor_classes"] = vendor_set(hw);
    f["net.visible"] = yes_or_unknown(hw.net_class);
    f["wifi.count"] = count_from(hw.net_class, hw.wireless.size());
    f["bluetooth.visible"] = yes_or_unknown(hw.bluetooth_class);
    f["bluetooth.count"] = count_from(hw.bluetooth_class, hw.bluetooth.size());
    f["sound.visible"] = yes_or_unknown(hw.sound_class);
    f["audio.count"] = count_from(hw.sound_class, hw.audio.size());
    f["block.visible"] = yes_or_unknown(hw.block_class);
    f["storage.count"] = count_from(hw.block_class, hw.storage.size());
    return f;
}

Truth evaluate_condition(const Condition& condition, const FlatFacts& facts) {
    const auto it = facts.find(condition.key);
    if (it == facts.end()) return Truth::Unknown;
    const Fact& fact = it->second;
    if (!fact.is_detected()) return Truth::Unknown;

    switch (condition.op) {
        case Op::Equals:
            return fact.value == condition.operand ? Truth::True : Truth::False;
        case Op::Contains: {
            const auto items = split_set(fact.value);
            const bool found = std::find(items.begin(), items.end(), condition.operand) != items.end();
            return found ? Truth::True : Truth::False;
        }
        case Op::AtLeast: {
            if (fact.value.empty() || fact.value.find_first_not_of("0123456789") != std::string::npos) {
                return Truth::Unknown;
            }
            const long value = std::strtol(fact.value.c_str(), nullptr, 10);
            return value >= condition.number ? Truth::True : Truth::False;
        }
    }
    return Truth::Unknown;
}

const std::vector<Rule>& default_rules() {
    // Rules use driver and vendor CLASSES and counts. No vendor or model names appear here
    // except as class labels produced by the scanner.
    static const std::vector<Rule> rules = {
        // GPU acceleration through Mesa KMS drivers.
        {"gpu-acceleration", {has("gpu.driver_classes", "mesa-supported")}, State::Available,
         "A Mesa-supported kernel driver is bound. Acceleration is expected but not benchmarked here.", ""},
        {"gpu-acceleration", {has("gpu.driver_classes", "nouveau")}, State::Limited,
         "Only the open nouveau driver is bound. Acceleration is reduced for many GPUs.",
         "Software rendering may be used for some applications."},
        // "unbound" is checked before "other": a GPU with no driver is the stronger finding.
        {"gpu-acceleration", {has("gpu.driver_classes", "unbound")}, State::Unavailable,
         "A GPU has no kernel driver bound.", "Software rendering fallback."},
        {"gpu-acceleration", {has("gpu.driver_classes", "other")}, State::Limited,
         "A GPU is bound to a driver that is not in the known list. Acceleration is not verified.",
         "Software rendering fallback."},
        {"gpu-acceleration", {eq("gpu.count", "0")}, State::Unavailable,
         "No GPU was found by the scanner.", "Software rendering fallback."},

        // NVIDIA: proprietary driver needs the NVIDIA image variant (ARCHITECTURE §2.4).
        {"nvidia-driver", {has("gpu.driver_classes", "nvidia-proprietary")}, State::Available,
         "The NVIDIA proprietary driver is bound. The NVIDIA image variant is required.", ""},
        {"nvidia-driver", {has("gpu.driver_classes", "nouveau")}, State::Limited,
         "An NVIDIA GPU uses the open nouveau driver. Acceleration is reduced.", "Use the NVIDIA image variant after testing."},
        {"nvidia-driver", {has("gpu.vendor_classes", "nvidia")}, State::Unavailable,
         "An NVIDIA GPU is present without the proprietary or nouveau driver.", "Software rendering fallback."},
        {"nvidia-driver", {}, State::Unavailable, "No NVIDIA GPU detected.", ""},

        // Optional devices: count of entries, with the class visibility deciding Unknown.
        {"wifi", {at_least("wifi.count", 1)}, State::Available,
         "A wireless interface is present. Driver behaviour is not tested per model.", ""},
        {"wifi", {eq("net.visible", "yes")}, State::Unavailable, "No wireless interface was found.", "Use a wired connection or a USB adapter."},

        {"bluetooth", {at_least("bluetooth.count", 1)}, State::Available,
         "A Bluetooth adapter is present. Pairing and profiles are not tested here.", ""},
        {"bluetooth", {eq("bluetooth.visible", "yes")}, State::Unavailable, "No Bluetooth adapter was found.", ""},

        {"audio", {at_least("audio.count", 1)}, State::Available,
         "A sound card is present. Output routing is not tested here.", ""},
        {"audio", {eq("sound.visible", "yes")}, State::Unavailable, "No sound card was found.", ""},

        {"storage", {at_least("storage.count", 1)}, State::Available,
         "A block storage device is present.", ""},
        {"storage", {eq("block.visible", "yes")}, State::Unavailable, "No storage device was found.", ""},

        // Platform requirements from ARCHITECTURE §2.4.
        {"uefi-boot", {eq("firmware.uefi", "yes")}, State::Available, "UEFI firmware is in use.", ""},
        {"uefi-boot", {eq("firmware.uefi", "no")}, State::Unavailable,
         "Legacy BIOS boot. The Banana target requires UEFI.", "Enable UEFI in firmware settings after checking the manufacturer documentation."},

        {"cpu-virtualization", {eq("cpu.virtualization", "yes")}, State::Available,
         "The CPU exposes a hardware virtualization flag. KVM still needs /dev/kvm.", ""},
        {"cpu-virtualization", {eq("cpu.virtualization", "no")}, State::Unavailable,
         "The CPU does not expose svm or vmx. Virtualization may be disabled in firmware.", ""},
    };
    return rules;
}

std::vector<std::string> feature_ids(const std::vector<Rule>& rules) {
    std::vector<std::string> out;
    for (const auto& rule : rules) {
        if (std::find(out.begin(), out.end(), rule.feature) == out.end()) out.push_back(rule.feature);
    }
    return out;
}

std::vector<std::string> keys_used(const std::vector<Rule>& rules) {
    std::set<std::string> keys;
    for (const auto& rule : rules) {
        for (const auto& condition : rule.when) keys.insert(condition.key);
    }
    return {keys.begin(), keys.end()};
}

std::vector<FeatureResult> evaluate(const FlatFacts& facts, const std::vector<Rule>& rules) {
    std::vector<FeatureResult> results;
    for (const auto& feature : feature_ids(rules)) {
        FeatureResult result;
        result.id = feature;
        result.state = State::Unknown;
        result.reason = "no rule matched the available facts";
        for (const auto& rule : rules) {
            if (rule.feature != feature) continue;
            bool any_unknown = false;
            bool any_false = false;
            for (const auto& condition : rule.when) {
                const Truth truth = evaluate_condition(condition, facts);
                if (truth == Truth::False) any_false = true;
                if (truth == Truth::Unknown) any_unknown = true;
            }
            if (any_false) continue;  // this rule does not apply
            if (any_unknown) {
                // Stop here: a later, broader rule must not claim a state this rule could not decide.
                result.state = State::Unknown;
                result.reason = "not enough reliable facts to decide this feature";
                break;
            }
            result.state = rule.state;
            result.reason = rule.reason;
            result.fallback = rule.fallback;
            break;
        }
        results.push_back(result);
    }
    return results;
}

}  // namespace banana::rules
