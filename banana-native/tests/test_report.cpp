#include <fstream>
#include <sstream>
#include <fstream>
#include <string>

#include "banana/hardware.hpp"
#include "banana/report.hpp"
#include "fixture_path.hpp"
#include "testing.hpp"
#include "tempdir.hpp"

using namespace banana;

namespace {

const char* kFixedTime = "2026-12-28T00:00:00Z";

std::string read_golden(const std::string& name) {
    std::ifstream in(std::string(BANANA_GOLDEN_DIR) + "/" + name, std::ios::binary);
    std::ostringstream text;
    text << in.rdbuf();
    return text.str();
}

}  // namespace

TEST_CASE("report: AMD golden file matches the rendered report byte for byte") {
    const std::string actual = report::render(scan(fixture("amd-amdgpu")), kFixedTime);
    CHECK_EQ(actual, read_golden("amd-amdgpu.json"));
}

TEST_CASE("report: unknown-hardware golden file matches the rendered report byte for byte") {
    const std::string actual = report::render(scan(fixture("unknown-hardware")), kFixedTime);
    CHECK_EQ(actual, read_golden("unknown-hardware.json"));
}

TEST_CASE("report: header fields identify the schema and state that no tier is assigned") {
    const std::string text = report::render(scan(fixture("intel-i915")), kFixedTime);
    CHECK(text.find("\"schema\": \"banana.hardware-report\"") != std::string::npos);
    CHECK(text.find("\"schema_version\": 1") != std::string::npos);
    CHECK(text.find("\"support_tier\": \"not-assigned\"") != std::string::npos);
    CHECK(text.find("\"generated_at\": \"2026-12-28T00:00:00Z\"") != std::string::npos);
}

TEST_CASE("report: Bluetooth adapter address is never written") {
    const std::string text = report::render(scan(fixture("amd-amdgpu")), kFixedTime);
    CHECK(text.find("address") == std::string::npos);
    CHECK(text.find("\"adapter\": \"hci0\"") != std::string::npos);
}

TEST_CASE("report: a fact that could not be read is written with status error and its reason") {
    const std::string text = report::render(scan(fixture("malformed-sysfs")), kFixedTime);
    CHECK(text.find("\"status\": \"error\"") != std::string::npos);
    CHECK(text.find("no flags line") != std::string::npos);
}

TEST_CASE("report: an empty root produces a report with no invented devices") {
    bt::TempDir dir;
    const std::string text = report::render(scan(dir.path()), kFixedTime);
    CHECK(text.find("\"gpus\": []") != std::string::npos);
    CHECK(text.find("\"wifi_interfaces\": []") != std::string::npos);
    CHECK(text.find("\"status\": \"not-detected\"") != std::string::npos);
}

TEST_CASE("report: generated_at timestamp has the expected ISO 8601 shape") {
    const std::string stamp = report::utc_now_iso8601();
    CHECK_EQ(stamp.size(), std::size_t{20});
    CHECK(stamp[4] == '-' && stamp[7] == '-' && stamp[10] == 'T' && stamp[19] == 'Z');
}
