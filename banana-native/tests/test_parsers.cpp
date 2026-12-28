#include <string>

#include "banana/hardware.hpp"
#include "banana/parsers.hpp"
#include "testing.hpp"

using namespace banana;

TEST_CASE("hex16 accepts sysfs hex and rejects everything else") {
    CHECK(parse::hex16("0x1002\n").has_value());
    CHECK_EQ(*parse::hex16("0x1002\n"), 0x1002u);
    CHECK_EQ(*parse::hex16("0xDEAD"), 0xDEADu);
    CHECK(!parse::hex16("1002").has_value());          // no 0x prefix
    CHECK(!parse::hex16("0xZZZZ").has_value());        // not hex
    CHECK(!parse::hex16("0x").has_value());            // no digits
    CHECK(!parse::hex16("0x10000").has_value());       // wider than 16 bits
    CHECK(!parse::hex16("").has_value());
}

TEST_CASE("PCI vendor IDs map to classes, unknown IDs stay unknown") {
    CHECK_EQ(parse::pci_vendor_class(0x1002), std::string("amd"));
    CHECK_EQ(parse::pci_vendor_class(0x1022), std::string("amd"));
    CHECK_EQ(parse::pci_vendor_class(0x8086), std::string("intel"));
    CHECK_EQ(parse::pci_vendor_class(0x10de), std::string("nvidia"));
    CHECK_EQ(parse::pci_vendor_class(0xdead), std::string("unknown"));
}

TEST_CASE("CPU vendor strings map to classes") {
    CHECK_EQ(parse::cpu_vendor_class("AuthenticAMD"), std::string("amd"));
    CHECK_EQ(parse::cpu_vendor_class("GenuineIntel"), std::string("intel"));
    CHECK_EQ(parse::cpu_vendor_class("Something"), std::string("unknown"));
}

TEST_CASE("cpuinfo: AMD with svm and no hypervisor flag") {
    const std::string text =
        "processor\t: 0\nvendor_id\t: AuthenticAMD\nmodel name\t: AMD Test CPU\nflags\t\t: fpu svm lm\n\n";
    const auto facts = parse::parse_cpuinfo(text, "/proc/cpuinfo");
    CHECK_EQ(facts.vendor_id.value, std::string("AuthenticAMD"));
    CHECK_EQ(facts.model.value, std::string("AMD Test CPU"));
    CHECK_EQ(facts.virtualization_extension.value, std::string("yes"));
    CHECK_EQ(facts.hypervisor.value, std::string("no"));
}

TEST_CASE("cpuinfo: Intel vmx and hypervisor flags") {
    const std::string text = "vendor_id : GenuineIntel\nflags : vmx hypervisor\n";
    const auto facts = parse::parse_cpuinfo(text, "/proc/cpuinfo");
    CHECK_EQ(facts.virtualization_extension.value, std::string("yes"));
    CHECK_EQ(facts.hypervisor.value, std::string("yes"));
}

TEST_CASE("cpuinfo: svm must be a whole flag, not a substring") {
    const std::string text = "vendor_id : AuthenticAMD\nflags : svm_lock nrip_save\n";
    const auto facts = parse::parse_cpuinfo(text, "/proc/cpuinfo");
    CHECK_EQ(facts.virtualization_extension.value, std::string("no"));
}

TEST_CASE("cpuinfo: only the first processor block is used") {
    const std::string text =
        "vendor_id : AuthenticAMD\nmodel name : First\nflags : fpu\n\n"
        "vendor_id : AuthenticAMD\nmodel name : Second\nflags : svm\n";
    const auto facts = parse::parse_cpuinfo(text, "/proc/cpuinfo");
    CHECK_EQ(facts.model.value, std::string("First"));
    CHECK_EQ(facts.virtualization_extension.value, std::string("no"));
}

TEST_CASE("cpuinfo: missing flags line is an Error, not a 'no'") {
    const auto facts = parse::parse_cpuinfo("vendor_id : GenuineIntel\n", "/proc/cpuinfo");
    CHECK(facts.virtualization_extension.status == Status::Error);
    CHECK(facts.hypervisor.status == Status::Error);
    CHECK(facts.model.status == Status::NotDetected);
}

TEST_CASE("cpuinfo: empty input gives NotDetected vendor, Error flags") {
    const auto facts = parse::parse_cpuinfo("", "/proc/cpuinfo");
    CHECK(facts.vendor_id.status == Status::NotDetected);
    CHECK(facts.virtualization_extension.status == Status::Error);
}

TEST_CASE("PCI id file parses to a normalised hex string") {
    const Fact fact = parse::pci_id("0x1002\n", "vendor");
    CHECK(fact.is_detected());
    CHECK_EQ(fact.value, std::string("0x1002"));
    const Fact bad = parse::pci_id("garbage", "vendor");
    CHECK(bad.status == Status::Error);
}

TEST_CASE("uevent DRIVER key: found, missing key, and no key at all") {
    CHECK_EQ(parse::uevent_value("PCI_ID=1002:1638\nDRIVER=amdgpu\n", "DRIVER", "u").value, std::string("amdgpu"));
    CHECK(parse::uevent_value("PCI_ID=1002:1638\n", "DRIVER", "u").status == Status::NotDetected);
    CHECK(parse::uevent_value("", "DRIVER", "u").status == Status::NotDetected);
}

TEST_CASE("uevent key must match at line start, not inside another value") {
    CHECK(parse::uevent_value("MODALIAS=DRIVER=fake\n", "DRIVER", "u").status == Status::NotDetected);
}

TEST_CASE("connector status accepts only the three kernel values") {
    CHECK_EQ(parse::connector_status("connected\n", "s").value, std::string("connected"));
    CHECK_EQ(parse::connector_status("disconnected", "s").value, std::string("disconnected"));
    CHECK_EQ(parse::connector_status("unknown", "s").value, std::string("unknown"));
    CHECK(parse::connector_status("maybe", "s").status == Status::Error);
}

TEST_CASE("rotational flag: 0 is no, 1 is yes, anything else is an Error") {
    CHECK_EQ(parse::rotational("0\n", "r").value, std::string("no"));
    CHECK_EQ(parse::rotational("1\n", "r").value, std::string("yes"));
    CHECK(parse::rotational("2\n", "r").status == Status::Error);
}

TEST_CASE("text value: trimmed, empty is NotDetected") {
    CHECK_EQ(parse::text_value("  FIXTURE SSD \n", "m").value, std::string("FIXTURE SSD"));
    CHECK(parse::text_value(" \n", "m").status == Status::NotDetected);
}

TEST_CASE("SecureBoot variable: 5 bytes, value byte 0 or 1 only") {
    const std::string on{'\x06', '\0', '\0', '\0', '\x01'};
    const std::string off{'\x06', '\0', '\0', '\0', '\x00'};
    const std::string weird{'\x06', '\0', '\0', '\0', '\x07'};
    CHECK_EQ(parse::secure_boot_variable(on, "v").value, std::string("enabled"));
    CHECK_EQ(parse::secure_boot_variable(off, "v").value, std::string("disabled"));
    CHECK(parse::secure_boot_variable(weird, "v").status == Status::Error);
    CHECK(parse::secure_boot_variable(on.substr(0, 4), "v").status == Status::Error);
}

TEST_CASE("driver names map to driver classes") {
    CHECK_EQ(classify_driver(""), std::string("unbound"));
    CHECK_EQ(classify_driver("amdgpu"), std::string("mesa-supported"));
    CHECK_EQ(classify_driver("i915"), std::string("mesa-supported"));
    CHECK_EQ(classify_driver("xe"), std::string("mesa-supported"));
    CHECK_EQ(classify_driver("nvidia"), std::string("nvidia-proprietary"));
    CHECK_EQ(classify_driver("nouveau"), std::string("nouveau"));
    CHECK_EQ(classify_driver("vendor-x"), std::string("other"));
}
