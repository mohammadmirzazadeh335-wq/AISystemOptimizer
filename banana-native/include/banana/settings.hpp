// Settings data model: a schema of known keys, a text file format, and safe loading and saving.
//
// File format (UTF-8, LF):
//   # banana-settings schema=1
//   theme=banana-night
//   reduce_effects=false
//
// Rules:
//  - Unknown keys are kept on save (a newer or other component may own them).
//  - An invalid value for a known key is replaced by its default, with a warning.
//  - A file that cannot be understood (too large, unreadable, or a newer schema) blocks saving,
//    so the document is never overwritten by an older version.
//  - Saving is atomic (see atomic_file.hpp).
#pragma once

#include <map>
#include <string>
#include <utility>
#include <vector>

#include "banana/atomic_file.hpp"

namespace banana::settings {

inline constexpr int kSchemaVersion = 1;
inline constexpr std::size_t kMaxFileBytes = 64 * 1024;

struct KeyDef {
    enum class Type { Bool, Enum };
    std::string key;
    Type type;
    std::string default_value;
    std::vector<std::string> allowed;  // for Enum
};

const std::vector<KeyDef>& schema();
const KeyDef* find_key(const std::string& key);

class Document {
public:
    Document();  // every known key at its default

    // Parses file text. Warnings are collected, never thrown.
    static Document parse(const std::string& text);

    std::string get(const std::string& key) const;
    bool set(const std::string& key, const std::string& value, std::string& error);
    std::string serialize() const;

    const std::vector<std::string>& warnings() const { return warnings_; }
    bool blocked() const { return blocked_; }
    const std::string& block_reason() const { return block_reason_; }

    // Used by load(), which knows about files that cannot be read at all.
    void block(const std::string& reason);

private:
    std::map<std::string, std::string> values_;
    std::vector<std::pair<std::string, std::string>> unknown_;  // preserved, in file order
    std::vector<std::string> warnings_;
    bool blocked_ = false;
    std::string block_reason_;
};

// Missing file: defaults, not blocked. Unreadable, too large, or newer schema: blocked.
Document load(const std::string& path);

enum class SaveStatus { Saved, RefusedBlocked, WriteFailed };

SaveStatus save(const std::string& path, const Document& document, std::string& error,
                const WriteOptions& options = {});

}  // namespace banana::settings
