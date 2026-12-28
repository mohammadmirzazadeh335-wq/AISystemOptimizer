// Compatibility report: a versioned JSON document built from the hardware model and the
// rule results. The schema is documented in banana-native/docs/REPORT_SCHEMA.md.
#pragma once

#include <string>
#include <vector>

#include "banana/hardware.hpp"
#include "banana/json.hpp"
#include "banana/rules.hpp"

namespace banana::report {

inline constexpr int kSchemaVersion = 1;
inline constexpr const char* kSchemaName = "banana.hardware-report";

Json build(const Hardware& hw, const std::vector<rules::FeatureResult>& features,
           const std::string& generated_at);

// Convenience: scan, evaluate the default rules, and render the report text.
std::string render(const Hardware& hw, const std::string& generated_at);

// Current UTC time as ISO 8601, e.g. "2026-12-28T10:00:00Z".
std::string utc_now_iso8601();

}  // namespace banana::report
