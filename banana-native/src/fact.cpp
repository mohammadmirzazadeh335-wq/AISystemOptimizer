#include "banana/fact.hpp"

namespace banana {

const char* status_name(Status status) {
    switch (status) {
        case Status::Detected: return "detected";
        case Status::NotDetected: return "not-detected";
        case Status::Error: return "error";
    }
    return "error";
}

Fact Fact::detected(std::string value, std::string source) {
    Fact fact;
    fact.status = Status::Detected;
    fact.value = std::move(value);
    fact.source = std::move(source);
    return fact;
}

Fact Fact::not_detected(std::string source) {
    Fact fact;
    fact.status = Status::NotDetected;
    fact.source = std::move(source);
    return fact;
}

Fact Fact::failed(std::string source, std::string message) {
    Fact fact;
    fact.status = Status::Error;
    fact.source = std::move(source);
    fact.error = std::move(message);
    return fact;
}

}  // namespace banana
