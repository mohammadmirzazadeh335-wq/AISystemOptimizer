#include "testing.hpp"

#include <exception>

namespace bt {

std::vector<Case>& registry() {
    static std::vector<Case> cases;
    return cases;
}

int& failures() {
    static int count = 0;
    return count;
}

void report_failure(const char* file, int line, const std::string& message) {
    std::cerr << "    " << file << ":" << line << ": " << message << "\n";
    ++failures();
}

}  // namespace bt

int main() {
    int passed = 0;
    int failed = 0;
    for (const auto& test : bt::registry()) {
        const int before = bt::failures();
        try {
            test.body();
        } catch (const bt::Abort&) {
            // already reported
        } catch (const std::exception& e) {
            bt::report_failure("", 0, std::string("unexpected exception: ") + e.what());
        }
        if (bt::failures() == before) {
            ++passed;
            std::cout << "PASS " << test.name << "\n";
        } else {
            ++failed;
            std::cout << "FAIL " << test.name << "\n";
        }
    }
    std::cout << "\n" << passed << " passed, " << failed << " failed, " << bt::registry().size() << " total\n";
    return failed == 0 ? 0 : 1;
}
