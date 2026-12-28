#pragma once

#include <string>

// Absolute path of a committed fixture tree, set by the Makefile.
inline std::string fixture(const std::string& name) {
    return std::string(BANANA_FIXTURE_DIR) + "/" + name;
}
