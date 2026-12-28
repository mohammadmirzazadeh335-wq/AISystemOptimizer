#include <string>

#include "banana/json.hpp"
#include "testing.hpp"

using namespace banana;

TEST_CASE("json_escape handles quotes, backslashes and control characters") {
    CHECK_EQ(json_escape("a\"b\\c"), std::string("a\\\"b\\\\c"));
    CHECK_EQ(json_escape("line\nnext\ttab"), std::string("line\\nnext\\ttab"));
    CHECK_EQ(json_escape(std::string(1, '\x01')), std::string("\\u0001"));
}

TEST_CASE("Json dumps objects and arrays with two-space indent and insertion order") {
    Json doc = Json::object();
    doc.set("b", Json::number(2));
    doc.set("a", Json::boolean(true));
    Json list = Json::array();
    list.push(Json::string("x"));
    doc.set("list", list);
    const std::string expected =
        "{\n"
        "  \"b\": 2,\n"
        "  \"a\": true,\n"
        "  \"list\": [\n"
        "    \"x\"\n"
        "  ]\n"
        "}\n";
    CHECK_EQ(doc.dump(), expected);
}

TEST_CASE("Json set replaces an existing key in place") {
    Json doc = Json::object();
    doc.set("k", Json::number(1));
    doc.set("other", Json::number(5));
    doc.set("k", Json::number(9));
    CHECK_EQ(doc.dump(), std::string("{\n  \"k\": 9,\n  \"other\": 5\n}\n"));
}

TEST_CASE("empty containers print compactly") {
    CHECK_EQ(Json::object().dump(), std::string("{}\n"));
    CHECK_EQ(Json::array().dump(), std::string("[]\n"));
}
