#include <cstdint>
#include <filesystem>
#include <fstream>
#include <iterator>
#include <set>
#include <string>

#include "banana/atomic_file.hpp"
#include "testing.hpp"
#include "tempdir.hpp"

using namespace banana;

namespace {

std::string slurp(const std::string& path) {
    std::ifstream in(path, std::ios::binary);
    return std::string((std::istreambuf_iterator<char>(in)), std::istreambuf_iterator<char>());
}

std::set<std::string> entries(const std::string& dir) {
    std::set<std::string> names;
    for (const auto& entry : std::filesystem::directory_iterator(dir)) {
        names.insert(entry.path().filename().string());
    }
    return names;
}

}  // namespace

TEST_CASE("atomic write creates a new file with exactly the given content") {
    bt::TempDir dir;
    const WriteResult result = write_file_atomic(dir.join("f"), "hello\n");
    CHECK(result.ok);
    CHECK_EQ(slurp(dir.join("f")), std::string("hello\n"));
}

TEST_CASE("atomic write replaces an existing file completely") {
    bt::TempDir dir;
    dir.write("f", "a much longer original content\n");
    CHECK(write_file_atomic(dir.join("f"), "short\n").ok);
    CHECK_EQ(slurp(dir.join("f")), std::string("short\n"));
}

TEST_CASE("atomic write leaves no temporary file behind on success") {
    bt::TempDir dir;
    CHECK(write_file_atomic(dir.join("f"), "x").ok);
    CHECK_EQ(entries(dir.path()), std::set<std::string>{"f"});
}

TEST_CASE("failure before commit keeps the original file and removes the temporary file") {
    bt::TempDir dir;
    dir.write("f", "original\n");
    WriteOptions options;
    options.fail_before_commit = true;
    const WriteResult result = write_file_atomic(dir.join("f"), "replacement\n", options);
    CHECK(!result.ok);
    CHECK(!result.error.empty());
    CHECK_EQ(slurp(dir.join("f")), std::string("original\n"));
    CHECK_EQ(entries(dir.path()), std::set<std::string>{"f"});
}

TEST_CASE("failure before commit with no original file creates nothing") {
    bt::TempDir dir;
    WriteOptions options;
    options.fail_before_commit = true;
    CHECK(!write_file_atomic(dir.join("f"), "x", options).ok);
    CHECK(entries(dir.path()).empty());
}

TEST_CASE("missing parent directory is reported, not created") {
    bt::TempDir dir;
    const WriteResult result = write_file_atomic(dir.join("missing/f"), "x");
    CHECK(!result.ok);
    CHECK(!std::filesystem::exists(dir.join("missing")));
}

TEST_CASE("empty content is written as an empty file") {
    bt::TempDir dir;
    CHECK(write_file_atomic(dir.join("e"), "").ok);
    CHECK(std::filesystem::file_size(dir.join("e")) == 0);
}
