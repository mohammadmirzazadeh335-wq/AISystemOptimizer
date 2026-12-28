#include <string>

#include "banana/fileio.hpp"
#include "testing.hpp"
#include "tempdir.hpp"

using namespace banana;

TEST_CASE("read_file: missing file is Missing, not Failed") {
    bt::TempDir dir;
    const auto result = fs::read_file(dir.join("nope"));
    CHECK(result.state == fs::ReadResult::State::Missing);
}

TEST_CASE("read_file: reads content exactly, including NUL bytes") {
    bt::TempDir dir;
    const std::string bytes{'a', '\0', 'b', '\n'};
    dir.write("f", bytes);
    const auto result = fs::read_file(dir.join("f"));
    CHECK(result.state == fs::ReadResult::State::Ok);
    CHECK(result.data == bytes);
}

TEST_CASE("read_file: directory is a Failed read") {
    bt::TempDir dir;
    dir.mkdir("sub");
    const auto result = fs::read_file(dir.join("sub"));
    CHECK(result.state == fs::ReadResult::State::Failed);
}

TEST_CASE("read_file: oversized file fails instead of being truncated") {
    bt::TempDir dir;
    dir.write("big", std::string(5000, 'x'));
    const auto result = fs::read_file(dir.join("big"), 4096);
    CHECK(result.state == fs::ReadResult::State::Failed);
    CHECK(result.data.empty());
}

TEST_CASE("read_file: file exactly at the limit is accepted") {
    bt::TempDir dir;
    dir.write("edge", std::string(4096, 'y'));
    const auto result = fs::read_file(dir.join("edge"), 4096);
    CHECK(result.state == fs::ReadResult::State::Ok);
    CHECK_EQ(result.data.size(), std::size_t{4096});
}

TEST_CASE("list_directory: sorted names without . and ..") {
    bt::TempDir dir;
    dir.write("b", "");
    dir.write("a", "");
    dir.mkdir("c");
    const auto listing = fs::list_directory(dir.path());
    CHECK(listing.state == fs::Listing::State::Ok);
    CHECK_EQ(listing.names.size(), std::size_t{3});
    CHECK_EQ(listing.names[0], std::string("a"));
    CHECK_EQ(listing.names[2], std::string("c"));
}

TEST_CASE("list_directory: missing directory is Missing, empty directory is Ok with no names") {
    bt::TempDir dir;
    CHECK(fs::list_directory(dir.join("absent")).state == fs::Listing::State::Missing);
    dir.mkdir("empty");
    const auto listing = fs::list_directory(dir.join("empty"));
    CHECK(listing.state == fs::Listing::State::Ok);
    CHECK(listing.names.empty());
}

TEST_CASE("list_directory: a regular file is Failed, not Missing") {
    bt::TempDir dir;
    dir.write("plain", "x");
    CHECK(fs::list_directory(dir.join("plain")).state == fs::Listing::State::Failed);
}

TEST_CASE("join: attaches absolute paths under a root, with or without a trailing slash") {
    CHECK_EQ(fs::join("", "/sys"), std::string("/sys"));
    CHECK_EQ(fs::join("/tmp/fx", "/sys"), std::string("/tmp/fx/sys"));
    CHECK_EQ(fs::join("/tmp/fx/", "/sys"), std::string("/tmp/fx/sys"));
}
