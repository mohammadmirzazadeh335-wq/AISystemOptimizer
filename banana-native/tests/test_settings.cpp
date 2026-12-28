#include <filesystem>
#include <fstream>
#include <iterator>
#include <string>

#include "banana/settings.hpp"
#include "testing.hpp"
#include "tempdir.hpp"

using namespace banana;
using settings::Document;
using settings::SaveStatus;

TEST_CASE("defaults: every known key has its default and the header is written") {
    const Document doc;
    CHECK_EQ(doc.get("reduce_effects"), std::string("false"));
    CHECK_EQ(doc.get("theme"), std::string("banana-night"));
    CHECK_EQ(doc.serialize(), std::string("# banana-settings schema=1\nreduce_effects=false\ntheme=banana-night\n"));
}

TEST_CASE("empty or blank file is a file with defaults, not an error") {
    CHECK(!Document::parse("").blocked());
    CHECK(!Document::parse("\n  \n").blocked());
    CHECK_EQ(Document::parse("\n\n").get("theme"), std::string("banana-night"));
}

TEST_CASE("values from a valid file are read; comments and blank lines are ignored") {
    const Document doc = Document::parse(
        "# banana-settings schema=1\n# a comment\n\nreduce_effects=true\ntheme=banana-day\n");
    CHECK(!doc.blocked());
    CHECK_EQ(doc.get("reduce_effects"), std::string("true"));
    CHECK_EQ(doc.get("theme"), std::string("banana-day"));
    CHECK(doc.warnings().empty());
}

TEST_CASE("leading blank lines before the header are allowed") {
    const Document doc = Document::parse("\n# banana-settings schema=1\nreduce_effects=true\n");
    CHECK(!doc.blocked());
    CHECK_EQ(doc.get("reduce_effects"), std::string("true"));
}

TEST_CASE("invalid value for a known key falls back to its default with a warning") {
    const Document doc = Document::parse("# banana-settings schema=1\nreduce_effects=maybe\ntheme=neon\n");
    CHECK_EQ(doc.get("reduce_effects"), std::string("false"));
    CHECK_EQ(doc.get("theme"), std::string("banana-night"));
    CHECK_EQ(doc.warnings().size(), std::size_t{2});
}

TEST_CASE("duplicate key: last value is used and a warning is recorded") {
    const Document doc = Document::parse("# banana-settings schema=1\ntheme=banana-day\ntheme=banana-night\n");
    CHECK_EQ(doc.get("theme"), std::string("banana-night"));
    CHECK(!doc.warnings().empty());
}

TEST_CASE("unknown keys are preserved on save, in file order, after the known keys") {
    const Document doc = Document::parse(
        "# banana-settings schema=1\nfuture_option=abc\nreduce_effects=true\nanother=1\n");
    const std::string out = doc.serialize();
    CHECK_EQ(out, std::string("# banana-settings schema=1\nreduce_effects=true\ntheme=banana-night\n"
                              "future_option=abc\nanother=1\n"));
}

TEST_CASE("file without the banana-settings header is blocked, so it is never overwritten") {
    const Document doc = Document::parse("theme=banana-day\n");
    CHECK(doc.blocked());
    CHECK(doc.block_reason().find("header") != std::string::npos);
}

TEST_CASE("newer schema version is blocked") {
    const Document doc = Document::parse("# banana-settings schema=2\ntheme=banana-day\n");
    CHECK(doc.blocked());
    CHECK(doc.block_reason().find("newer") != std::string::npos);
}

TEST_CASE("schema version that is not a plain number is blocked") {
    CHECK(Document::parse("# banana-settings schema=x\n").blocked());
    CHECK(Document::parse("# banana-settings schema=\n").blocked());
    CHECK(Document::parse("# banana-settings schema=0\n").blocked());
    CHECK(Document::parse("# banana-settings schema=99999999999999\n").blocked());
}

TEST_CASE("line without '=' is ignored with a warning") {
    const Document doc = Document::parse("# banana-settings schema=1\nthis is not a setting\n");
    CHECK(!doc.blocked());
    CHECK_EQ(doc.warnings().size(), std::size_t{1});
}

TEST_CASE("set: rejects unknown keys and invalid values, accepts valid ones") {
    Document doc;
    std::string error;
    CHECK(!doc.set("nope", "x", error));
    CHECK(error.find("unknown") != std::string::npos);
    CHECK(!doc.set("theme", "neon", error));
    CHECK(!doc.set("reduce_effects", "yes", error));
    CHECK(doc.set("theme", "banana-day", error));
    CHECK_EQ(doc.get("theme"), std::string("banana-day"));
}

TEST_CASE("load: missing file gives defaults and is not blocked") {
    bt::TempDir dir;
    const Document doc = settings::load(dir.join("settings"));
    CHECK(!doc.blocked());
    CHECK_EQ(doc.get("theme"), std::string("banana-night"));
}

TEST_CASE("load: oversized file is blocked") {
    bt::TempDir dir;
    dir.write("settings", "# banana-settings schema=1\n" + std::string(settings::kMaxFileBytes, 'a'));
    CHECK(settings::load(dir.join("settings")).blocked());
}

TEST_CASE("save and load round trip in a temporary directory") {
    bt::TempDir dir;
    const std::string path = dir.join("settings");
    Document doc = settings::load(path);
    std::string error;
    CHECK(doc.set("theme", "banana-day", error));
    CHECK(doc.set("reduce_effects", "true", error));
    CHECK(settings::save(path, doc, error) == SaveStatus::Saved);

    const Document back = settings::load(path);
    CHECK(!back.blocked());
    CHECK_EQ(back.get("theme"), std::string("banana-day"));
    CHECK_EQ(back.get("reduce_effects"), std::string("true"));
}

TEST_CASE("save keeps unknown keys from a file written by another component") {
    bt::TempDir dir;
    const std::string path = dir.join("settings");
    dir.write("settings", "# banana-settings schema=1\nshell_layout=grid\n");
    Document doc = settings::load(path);
    std::string error;
    CHECK(settings::save(path, doc, error) == SaveStatus::Saved);
    CHECK(settings::load(path).serialize().find("shell_layout=grid") != std::string::npos);
}

TEST_CASE("a blocked document is refused and the existing file is left unchanged") {
    bt::TempDir dir;
    const std::string path = dir.join("settings");
    const std::string newer = "# banana-settings schema=2\ntheme=future\n";
    dir.write("settings", newer);
    const Document doc = settings::load(path);
    CHECK(doc.blocked());
    std::string error;
    CHECK(settings::save(path, doc, error) == SaveStatus::RefusedBlocked);
    CHECK(!error.empty());
    CHECK_EQ(settings::load(path).block_reason(), doc.block_reason());
    std::ifstream in(path, std::ios::binary);
    std::string after((std::istreambuf_iterator<char>(in)), std::istreambuf_iterator<char>());
    CHECK_EQ(after, newer);
}

TEST_CASE("save into a missing directory reports WriteFailed and creates nothing") {
    bt::TempDir dir;
    const std::string path = dir.join("no-such-dir/settings");
    std::string error;
    CHECK(settings::save(path, Document(), error) == SaveStatus::WriteFailed);
    CHECK(!error.empty());
    CHECK(!std::filesystem::exists(path));
}
