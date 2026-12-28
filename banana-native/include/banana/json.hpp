// Minimal JSON value with deterministic, pretty-printed output.
//
// Only what the report needs: null, bool, integer, string, array, object (insertion order kept).
// There is no parser: Banana only writes reports and settings files as text it controls.
#pragma once

#include <string>
#include <vector>

namespace banana {

class Json {
public:
    enum class Kind { Null, Bool, Number, String, Array, Object };

    Json() = default;
    static Json boolean(bool value);
    static Json number(long long value);
    static Json string(std::string value);
    static Json array();
    static Json object();

    Json& push(Json value);                          // arrays only
    Json& set(const std::string& key, Json value);   // objects only; replaces an existing key

    Kind kind() const { return kind_; }
    std::string dump() const;  // two-space indent, LF newlines, trailing newline

private:
    void write(std::string& out, int depth) const;

    Kind kind_ = Kind::Null;
    bool bool_ = false;
    long long number_ = 0;
    std::string string_;
    std::vector<Json> items_;          // array elements, or object values
    std::vector<std::string> keys_;    // object keys, parallel to items_
};

// Escapes a string for use inside JSON quotes (", \, control characters).
std::string json_escape(const std::string& text);

}  // namespace banana
