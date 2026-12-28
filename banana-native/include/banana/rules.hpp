// Compatibility rule engine.
//
// Rules are data: a feature, a list of conditions over flattened fact keys, and the state and
// text to report. The engine has no vendor or model branches. Conditions read only the
// flattened facts below, so hardware-specific behaviour comes from the classes produced by
// the scanner (for example driver class "nvidia-proprietary"), not from names.
//
// Three-valued logic: a condition is True, False or Unknown. A missing or Error fact is
// Unknown. A rule whose conditions are all True matches. If an earlier condition is False the
// rule does not match. If no condition is False but one is Unknown, the result is Unknown:
// the engine never claims a state it cannot decide.
#pragma once

#include <map>
#include <string>
#include <vector>

#include "banana/fact.hpp"
#include "banana/hardware.hpp"

namespace banana::rules {

enum class State { Available, Limited, Unavailable, Unknown };

const char* state_name(State state);

struct FeatureResult {
    std::string id;
    State state = State::Unknown;
    std::string reason;
    std::string fallback;
};

using FlatFacts = std::map<std::string, Fact>;

// Keys used by rules. Values: yes/no flags, enumerations, comma-separated sets, or counts.
FlatFacts flatten(const Hardware& hw);

enum class Op { Equals, Contains, AtLeast };

struct Condition {
    std::string key;
    Op op;
    std::string operand;  // Equals / Contains
    long number;          // AtLeast
};

struct Rule {
    std::string feature;
    std::vector<Condition> when;  // all must be True
    State state;
    std::string reason;
    std::string fallback;
};

enum class Truth { False, True, Unknown };

Truth evaluate_condition(const Condition& condition, const FlatFacts& facts);

// The shipped rule set. Order matters: the first matching rule per feature wins.
const std::vector<Rule>& default_rules();

// Features in the order they first appear in rules.
std::vector<std::string> feature_ids(const std::vector<Rule>& rules);

// Every key a rule reads. Tests check that all of them exist in flatten().
std::vector<std::string> keys_used(const std::vector<Rule>& rules);

std::vector<FeatureResult> evaluate(const FlatFacts& facts, const std::vector<Rule>& rules);

}  // namespace banana::rules
