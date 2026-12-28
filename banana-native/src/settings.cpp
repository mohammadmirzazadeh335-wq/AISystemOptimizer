#include "banana/settings.hpp"

#include <cstdlib>
#include <sstream>

#include "banana/fileio.hpp"
#include "banana/parsers.hpp"

namespace banana::settings {

namespace {

const std::string kHeaderPrefix = "# banana-settings schema=";

bool is_valid(const KeyDef& def, const std::string& value) {
    if (def.type == KeyDef::Type::Bool) return value == "true" || value == "false";
    for (const auto& allowed : def.allowed) {
        if (allowed == value) return true;
    }
    return false;
}

}  // namespace

const std::vector<KeyDef>& schema() {
    static const std::vector<KeyDef> defs = {
        {"reduce_effects", KeyDef::Type::Bool, "false", {}},
        {"theme", KeyDef::Type::Enum, "banana-night", {"banana-night", "banana-day"}},
    };
    return defs;
}

const KeyDef* find_key(const std::string& key) {
    for (const auto& def : schema()) {
        if (def.key == key) return &def;
    }
    return nullptr;
}

Document::Document() {
    for (const auto& def : schema()) values_[def.key] = def.default_value;
}

void Document::block(const std::string& reason) {
    blocked_ = true;
    block_reason_ = reason;
}

Document Document::parse(const std::string& text) {
    Document doc;
    if (parse::trim(text).empty()) return doc;  // an empty file is a file with defaults

    std::istringstream in(text);
    std::string line;
    bool header_seen = false;
    std::map<std::string, bool> seen;  // duplicate detection for known keys

    while (std::getline(in, line)) {
        const std::string t = parse::trim(line);
        if (!header_seen) {
            if (t.empty()) continue;  // blank lines may precede the header
            if (t.compare(0, kHeaderPrefix.size(), kHeaderPrefix) != 0) {
                doc.block("file does not start with a banana-settings header; it is not overwritten");
                return doc;
            }
            const std::string number = t.substr(kHeaderPrefix.size());
            if (number.empty() || number.size() > 4 ||
                number.find_first_not_of("0123456789") != std::string::npos) {
                doc.block("schema version is not a number");
                return doc;
            }
            const long version = std::strtol(number.c_str(), nullptr, 10);
            if (version > kSchemaVersion) {
                doc.block("file was written by a newer schema (" + number + "); saving is refused");
                return doc;
            }
            if (version < 1) {
                doc.block("schema version 0 is not valid");
                return doc;
            }
            header_seen = true;
            continue;
        }
        if (t.empty() || t[0] == '#') continue;
        const auto eq = t.find('=');
        if (eq == std::string::npos) {
            doc.warnings_.push_back("line without '=' ignored: " + t);
            continue;
        }
        const std::string key = parse::trim(t.substr(0, eq));
        const std::string value = parse::trim(t.substr(eq + 1));
        const KeyDef* def = find_key(key);
        if (def == nullptr) {
            doc.unknown_.emplace_back(key, value);  // preserved on save
            continue;
        }
        if (seen[key]) {
            doc.warnings_.push_back("duplicate key '" + key + "'; the last value is used");
        }
        seen[key] = true;
        if (!is_valid(*def, value)) {
            doc.warnings_.push_back("invalid value for '" + key + "'; default used");
            doc.values_[key] = def->default_value;
        } else {
            doc.values_[key] = value;
        }
    }
    if (!header_seen) doc.block("file has no banana-settings header; it is not overwritten");
    return doc;
}

std::string Document::get(const std::string& key) const {
    const auto it = values_.find(key);
    return it == values_.end() ? "" : it->second;
}

bool Document::set(const std::string& key, const std::string& value, std::string& error) {
    const KeyDef* def = find_key(key);
    if (def == nullptr) {
        error = "unknown setting: " + key;
        return false;
    }
    if (!is_valid(*def, value)) {
        error = "invalid value for " + key;
        return false;
    }
    values_[key] = value;
    return true;
}

std::string Document::serialize() const {
    std::string out = kHeaderPrefix + std::to_string(kSchemaVersion) + "\n";
    for (const auto& def : schema()) out += def.key + "=" + get(def.key) + "\n";
    for (const auto& [key, value] : unknown_) out += key + "=" + value + "\n";
    return out;
}

Document load(const std::string& path) {
    const fs::ReadResult result = fs::read_file(path, kMaxFileBytes);
    switch (result.state) {
        case fs::ReadResult::State::Missing:
            return Document();
        case fs::ReadResult::State::Failed: {
            Document doc;
            doc.block("settings file cannot be read: " + result.error);
            return doc;
        }
        case fs::ReadResult::State::Ok:
            return Document::parse(result.data);
    }
    Document doc;
    doc.block("settings file state is unknown");
    return doc;
}

SaveStatus save(const std::string& path, const Document& document, std::string& error,
                const WriteOptions& options) {
    if (document.blocked()) {
        error = document.block_reason();
        return SaveStatus::RefusedBlocked;
    }
    const WriteResult result = write_file_atomic(path, document.serialize(), options);
    if (!result.ok) {
        error = result.error;
        return SaveStatus::WriteFailed;
    }
    return SaveStatus::Saved;
}

}  // namespace banana::settings
