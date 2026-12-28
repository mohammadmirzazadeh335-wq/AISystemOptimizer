// banana-hwreport: read-only hardware report as JSON on stdout.
//
// Usage:
//   banana-hwreport                 scan the live system (read-only)
//   banana-hwreport --root DIR      scan a fixture tree instead (for tests and bug reports)
//   banana-hwreport --generated-at TIME   fixed timestamp, used by golden tests
#include <cstring>
#include <iostream>
#include <string>

#include "banana/hardware.hpp"
#include "banana/report.hpp"

int main(int argc, char** argv) {
    std::string root;
    std::string generated_at;
    for (int i = 1; i < argc; ++i) {
        if (std::strcmp(argv[i], "--root") == 0 && i + 1 < argc) {
            root = argv[++i];
        } else if (std::strcmp(argv[i], "--generated-at") == 0 && i + 1 < argc) {
            generated_at = argv[++i];
        } else {
            std::cerr << "usage: banana-hwreport [--root DIR] [--generated-at TIME]\n";
            return 64;
        }
    }
    if (generated_at.empty()) generated_at = banana::report::utc_now_iso8601();
    const banana::Hardware hw = banana::scan(root);
    std::cout << banana::report::render(hw, generated_at);
    return 0;
}
