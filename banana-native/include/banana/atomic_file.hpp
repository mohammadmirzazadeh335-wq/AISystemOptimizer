// Atomic file replacement on POSIX (Linux is the target).
//
// Sequence: write a unique temporary file in the same directory, fsync it, rename it over the
// target (rename is atomic within one filesystem), then fsync the directory so the rename
// survives a crash. On any failure the temporary file is removed and the target is untouched.
#pragma once

#include <string>

namespace banana {

struct WriteOptions {
    // Test hook: simulate a failure after the temporary file is written and before the rename.
    bool fail_before_commit = false;
};

struct WriteResult {
    bool ok = false;
    std::string error;
};

WriteResult write_file_atomic(const std::string& path, const std::string& content,
                              const WriteOptions& options = {});

}  // namespace banana
