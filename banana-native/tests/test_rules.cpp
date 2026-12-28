#include <stdexcept>
#include <string>

#include "banana/hardware.hpp"
#include "banana/rules.hpp"
#include "fixture_path.hpp"
#include "testing.hpp"
#include "tempdir.hpp"

using namespace banana;
using rules::State;

namespace {

State state_of(const std::vector<rules::FeatureResult>& results, const std::string& id) {
    for (const auto& result : results) {
        if (result.id == id) return result.state;
    }
    throw std::runtime_error("no feature " + id);
}

std::vector<rules::FeatureResult> evaluate_fixture(const std::string& name) {
    const Hardware hw = scan(fixture(name));
    return rules::evaluate(rules::flatten(hw), rules::default_rules());
}

}  // namespace

TEST_CASE("condition: missing key and non-detected facts are Unknown") {
    rules::FlatFacts facts;
    const rules::Condition eq_x{"k", rules::Op::Equals, "x", 0};
    CHECK(rules::evaluate_condition(eq_x, facts) == rules::Truth::Unknown);
    facts["k"] = Fact::not_detected("s");
    CHECK(rules::evaluate_condition(eq_x, facts) == rules::Truth::Unknown);
    facts["k"] = Fact::failed("s", "bad");
    CHECK(rules::evaluate_condition(eq_x, facts) == rules::Truth::Unknown);
}

TEST_CASE("condition: Contains matches whole tokens only") {
    rules::FlatFacts facts;
    facts["set"] = Fact::detected("amdgpu-thing,bb", "s");
    CHECK(rules::evaluate_condition({"set", rules::Op::Contains, "bb", 0}, facts) == rules::Truth::True);
    CHECK(rules::evaluate_condition({"set", rules::Op::Contains, "b", 0}, facts) == rules::Truth::False);
    facts["set"] = Fact::detected("", "s");  // empty set means nothing is present
    CHECK(rules::evaluate_condition({"set", rules::Op::Contains, "b", 0}, facts) == rules::Truth::False);
}

TEST_CASE("condition: AtLeast on counts; non-numeric values are Unknown") {
    rules::FlatFacts facts;
    facts["n"] = Fact::detected("0", "s");
    CHECK(rules::evaluate_condition({"n", rules::Op::AtLeast, "", 1}, facts) == rules::Truth::False);
    facts["n"] = Fact::detected("2", "s");
    CHECK(rules::evaluate_condition({"n", rules::Op::AtLeast, "", 1}, facts) == rules::Truth::True);
    facts["n"] = Fact::detected("two", "s");
    CHECK(rules::evaluate_condition({"n", rules::Op::AtLeast, "", 1}, facts) == rules::Truth::Unknown);
}

TEST_CASE("engine: a rule that cannot be decided stops the feature at Unknown") {
    // Rule 1 is Unknown (missing fact). Rule 2 would say Unavailable. It must not be used.
    const std::vector<rules::Rule> custom = {
        {"f", {{"missing", rules::Op::Equals, "yes", 0}}, State::Available, "a", ""},
        {"f", {}, State::Unavailable, "b", ""},
    };
    const auto results = rules::evaluate({}, custom);
    CHECK_EQ(results.size(), std::size_t{1});
    CHECK(results[0].state == State::Unknown);
}

TEST_CASE("engine: a False condition lets the next rule apply") {
    rules::FlatFacts facts;
    facts["k"] = Fact::detected("no", "s");
    const std::vector<rules::Rule> custom = {
        {"f", {{"k", rules::Op::Equals, "yes", 0}}, State::Available, "a", ""},
        {"f", {}, State::Unavailable, "b", ""},
    };
    const auto results = rules::evaluate(facts, custom);
    CHECK(results[0].state == State::Unavailable);
    CHECK_EQ(results[0].reason, std::string("b"));
}

TEST_CASE("engine: no matching rule gives Unknown with an explicit reason") {
    const std::vector<rules::Rule> custom = {
        {"f", {{"k", rules::Op::Equals, "yes", 0}}, State::Available, "a", ""},
    };
    const auto results = rules::evaluate({{"k", Fact::detected("no", "s")}}, custom);
    CHECK(results[0].state == State::Unknown);
    CHECK(results[0].reason.find("no rule") != std::string::npos);
}

TEST_CASE("rule set: features appear once each, in the order of their first rule") {
    const auto ids = rules::feature_ids(rules::default_rules());
    const std::vector<std::string> expected = {"gpu-acceleration", "nvidia-driver", "wifi", "bluetooth",
                                               "audio", "storage", "uefi-boot", "cpu-virtualization"};
    CHECK_EQ(ids.size(), expected.size());
    for (std::size_t i = 0; i < expected.size(); ++i) CHECK_EQ(ids[i], expected[i]);
}

TEST_CASE("rule set: every key a rule reads is produced by flatten() for a real scan") {
    const Hardware hw = scan(fixture("amd-amdgpu"));
    const auto facts = rules::flatten(hw);
    for (const auto& key : rules::keys_used(rules::default_rules())) {
        CHECK(facts.count(key) == 1);
    }
}

TEST_CASE("rule set: every key a rule reads is also produced when nothing is visible") {
    bt::TempDir dir;
    const auto facts = rules::flatten(scan(dir.path()));
    for (const auto& key : rules::keys_used(rules::default_rules())) {
        CHECK(facts.count(key) == 1);
    }
}

TEST_CASE("AMD fixture: GPU, Wi-Fi, Bluetooth, audio, storage, UEFI and virtualization are available") {
    const auto results = evaluate_fixture("amd-amdgpu");
    CHECK(state_of(results, "gpu-acceleration") == State::Available);
    CHECK(state_of(results, "nvidia-driver") == State::Unavailable);
    CHECK(state_of(results, "wifi") == State::Available);
    CHECK(state_of(results, "bluetooth") == State::Available);
    CHECK(state_of(results, "audio") == State::Available);
    CHECK(state_of(results, "storage") == State::Available);
    CHECK(state_of(results, "uefi-boot") == State::Available);
    CHECK(state_of(results, "cpu-virtualization") == State::Available);
}

TEST_CASE("Intel fixture: Intel i915 is Mesa-supported; no NVIDIA GPU is reported as Unavailable") {
    const auto results = evaluate_fixture("intel-i915");
    CHECK(state_of(results, "gpu-acceleration") == State::Available);
    CHECK(state_of(results, "nvidia-driver") == State::Unavailable);
    CHECK(state_of(results, "wifi") == State::Available);
}

TEST_CASE("hybrid fixture: NVIDIA proprietary driver is Available; Wi-Fi absent is Unavailable") {
    const auto results = evaluate_fixture("nvidia-hybrid");
    CHECK(state_of(results, "gpu-acceleration") == State::Available);
    CHECK(state_of(results, "nvidia-driver") == State::Available);
    CHECK(state_of(results, "wifi") == State::Unavailable);
    CHECK(state_of(results, "bluetooth") == State::Unknown);  // class directory absent
    CHECK(state_of(results, "audio") == State::Available);
}

TEST_CASE("legacy fixture: nouveau is Limited, legacy BIOS and disabled virtualization are Unavailable") {
    const auto results = evaluate_fixture("legacy-nouveau");
    CHECK(state_of(results, "gpu-acceleration") == State::Limited);
    CHECK(state_of(results, "nvidia-driver") == State::Limited);
    CHECK(state_of(results, "uefi-boot") == State::Unavailable);
    CHECK(state_of(results, "cpu-virtualization") == State::Unavailable);
    CHECK(state_of(results, "audio") == State::Unknown);  // no sound class in this fixture
}

TEST_CASE("unknown fixture: an unbound GPU makes acceleration Unavailable, not Limited") {
    const auto results = evaluate_fixture("unknown-hardware");
    CHECK(state_of(results, "gpu-acceleration") == State::Unavailable);
    CHECK(state_of(results, "cpu-virtualization") == State::Unavailable);
    CHECK(state_of(results, "bluetooth") == State::Unknown);
}

TEST_CASE("malformed fixture: unreadable virtualization flags are Unknown, not Unavailable") {
    const auto results = evaluate_fixture("malformed-sysfs");
    CHECK(state_of(results, "cpu-virtualization") == State::Unknown);
    CHECK(state_of(results, "gpu-acceleration") == State::Available);
    CHECK(state_of(results, "wifi") == State::Available);
}

TEST_CASE("empty root: nothing is claimed, so every feature is Unknown") {
    bt::TempDir dir;
    const auto results = rules::evaluate(rules::flatten(scan(dir.path())), rules::default_rules());
    for (const auto& result : results) {
        CHECK(result.state == State::Unknown);
    }
}

TEST_CASE("visible DRM with no GPUs: acceleration and NVIDIA are Unavailable") {
    bt::TempDir dir;
    dir.mkdir("sys/class/drm");
    const auto results = rules::evaluate(rules::flatten(scan(dir.path())), rules::default_rules());
    CHECK(state_of(results, "gpu-acceleration") == State::Unavailable);
    CHECK(state_of(results, "nvidia-driver") == State::Unavailable);
}
