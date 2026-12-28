#include "banana/parsers.hpp"

#include <cstdio>
#include <sstream>
#include <vector>

namespace banana::parse {

namespace {

bool is_hex_digit(char c) {
    return (c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F');
}

// Returns the value of the first KEY= line in a uevent-style text, or empty.
std::string key_line_value(const std::string& text, const std::string& key) {
    std::istringstream in(text);
    std::string line;
    const std::string prefix = key + "=";
    while (std::getline(in, line)) {
        std::string t = trim(line);
        if (t.compare(0, prefix.size(), prefix) == 0) return trim(t.substr(prefix.size()));
    }
    return "";
}

}  // namespace

std::string trim(const std::string& text) {
    const char* ws = " \t\r\n";
    const auto first = text.find_first_not_of(ws);
    if (first == std::string::npos) return "";
    const auto last = text.find_last_not_of(ws);
    return text.substr(first, last - first + 1);
}

std::optional<std::uint32_t> hex16(const std::string& text) {
    const std::string t = trim(text);
    if (t.size() < 3 || t.size() > 6 || t.compare(0, 2, "0x") != 0) return std::nullopt;
    std::uint32_t value = 0;
    for (std::size_t i = 2; i < t.size(); ++i) {
        if (!is_hex_digit(t[i])) return std::nullopt;
        const char c = t[i];
        const std::uint32_t digit = (c >= '0' && c <= '9')   ? static_cast<std::uint32_t>(c - '0')
                                    : (c >= 'a' && c <= 'f') ? static_cast<std::uint32_t>(c - 'a' + 10)
                                                             : static_cast<std::uint32_t>(c - 'A' + 10);
        value = value * 16 + digit;
    }
    if (value > 0xFFFF) return std::nullopt;
    return value;
}

std::string pci_vendor_class(std::uint32_t vendor_id) {
    switch (vendor_id) {
        case 0x1002:  // AMD / ATI
        case 0x1022:  // AMD (newer IDs)
            return "amd";
        case 0x8086:  // Intel
            return "intel";
        case 0x10de:  // NVIDIA
            return "nvidia";
        default:
            return "unknown";
    }
}

std::string cpu_vendor_class(const std::string& vendor_id) {
    if (vendor_id == "GenuineIntel") return "intel";
    if (vendor_id == "AuthenticAMD") return "amd";
    return "unknown";
}

CpuFacts parse_cpuinfo(const std::string& text, const std::string& source) {
    std::istringstream in(text);
    std::string line;
    std::string vendor, model, flags;
    bool have_vendor = false, have_model = false, have_flags = false;
    bool in_first_block = false;

    while (std::getline(in, line)) {
        if (trim(line).empty()) {
            if (in_first_block) break;  // end of the first processor block
            continue;
        }
        in_first_block = true;
        const auto colon = line.find(':');
        if (colon == std::string::npos) continue;
        const std::string key = trim(line.substr(0, colon));
        const std::string value = trim(line.substr(colon + 1));
        if (key == "vendor_id" && !have_vendor) { vendor = value; have_vendor = true; }
        else if (key == "model name" && !have_model) { model = value; have_model = true; }
        else if (key == "flags" && !have_flags) { flags = value; have_flags = true; }
    }

    CpuFacts facts;
    facts.vendor_id = (have_vendor && !vendor.empty()) ? Fact::detected(vendor, source)
                                                       : Fact::not_detected(source);
    facts.model = (have_model && !model.empty()) ? Fact::detected(model, source)
                                                 : Fact::not_detected(source);
    if (!have_flags) {
        facts.virtualization_extension = Fact::failed(source, "no flags line in the first processor block");
        facts.hypervisor = Fact::failed(source, "no flags line in the first processor block");
        return facts;
    }
    bool virt = false, hypervisor = false;
    std::istringstream tokens(flags);
    std::string flag;
    while (tokens >> flag) {
        if (flag == "svm" || flag == "vmx") virt = true;
        if (flag == "hypervisor") hypervisor = true;
    }
    facts.virtualization_extension = Fact::detected(virt ? "yes" : "no", source);
    facts.hypervisor = Fact::detected(hypervisor ? "yes" : "no", source);
    return facts;
}

Fact pci_id(const std::string& text, const std::string& source) {
    const auto value = hex16(text);
    if (!value) return Fact::failed(source, "not a hexadecimal PCI ID");
    char buf[8];
    std::snprintf(buf, sizeof(buf), "0x%04x", static_cast<unsigned>(*value));
    return Fact::detected(buf, source);
}

Fact uevent_value(const std::string& text, const std::string& key, const std::string& source) {
    const std::string value = key_line_value(text, key);
    if (value.empty()) return Fact::not_detected(source);
    return Fact::detected(value, source);
}

Fact connector_status(const std::string& text, const std::string& source) {
    const std::string t = trim(text);
    if (t == "connected" || t == "disconnected" || t == "unknown") return Fact::detected(t, source);
    return Fact::failed(source, "unexpected connector status");
}

Fact rotational(const std::string& text, const std::string& source) {
    const std::string t = trim(text);
    if (t == "1") return Fact::detected("yes", source);
    if (t == "0") return Fact::detected("no", source);
    return Fact::failed(source, "expected 0 or 1");
}

Fact text_value(const std::string& text, const std::string& source) {
    const std::string t = trim(text);
    if (t.empty()) return Fact::not_detected(source);
    return Fact::detected(t, source);
}

Fact secure_boot_variable(const std::string& bytes, const std::string& source) {
    if (bytes.size() != 5) {
        return Fact::failed(source, "expected 5 bytes (4 attribute bytes and 1 value byte), got " +
                                        std::to_string(bytes.size()));
    }
    const unsigned char value = static_cast<unsigned char>(bytes[4]);
    if (value == 0) return Fact::detected("disabled", source);
    if (value == 1) return Fact::detected("enabled", source);
    return Fact::failed(source, "unexpected SecureBoot value byte");
}

}  // namespace banana::parse
