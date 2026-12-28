// Read-only file access used by the hardware scanner.
//
// Nothing here writes. Paths are plain strings; the scanner joins a root directory
// (empty string for the live system, a fixture directory in tests) with absolute sysfs paths.
#pragma once

#include <cstddef>
#include <string>
#include <vector>

namespace banana::fs {

struct ReadResult {
    enum class State { Missing, Ok, Failed };
    State state = State::Missing;
    std::string data;
    std::string error;
};

// Reads at most max_bytes. Files larger than the limit fail instead of being truncated.
ReadResult read_file(const std::string& path, std::size_t max_bytes = 64 * 1024);

bool path_exists(const std::string& path);  // follows symlinks
bool is_directory(const std::string& path); // follows symlinks

struct Listing {
    enum class State { Missing, Ok, Failed };
    State state = State::Missing;
    std::vector<std::string> names;  // sorted, without . and ..
    std::string error;
};

Listing list_directory(const std::string& path);

// Joins a scan root and an absolute system path: join("", "/sys") == "/sys";
// join("/tmp/fixture/", "/sys") == "/tmp/fixture/sys".
std::string join(const std::string& root, const std::string& absolute_path);

}  // namespace banana::fs
