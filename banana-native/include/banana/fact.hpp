// Fact: one value read from the system, with its status and source.
//
// Rule for the whole native core: a value that was not found is NotDetected, a value that
// could not be read or parsed is Error. Neither is ever replaced by a guess. Every Fact
// records where it came from so a report can be checked by hand.
#pragma once

#include <string>

namespace banana {

enum class Status { Detected, NotDetected, Error };

const char* status_name(Status status);

struct Fact {
    Status status = Status::NotDetected;
    std::string value;   // normalised value; empty unless Detected
    std::string source;  // where the value came from, e.g. "/sys/class/drm/card0/device/vendor"
    std::string error;   // reason, only when status == Error

    static Fact detected(std::string value, std::string source);
    static Fact not_detected(std::string source);
    static Fact failed(std::string source, std::string message);

    bool is_detected() const { return status == Status::Detected; }
};

}  // namespace banana
