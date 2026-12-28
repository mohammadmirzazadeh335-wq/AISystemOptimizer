// Temporary directory for tests. Generated data lives here and is removed afterwards.
#pragma once

#include <cstdlib>
#include <filesystem>
#include <fstream>
#include <stdexcept>
#include <string>

namespace bt {

class TempDir {
public:
    TempDir() {
        std::string pattern = (std::filesystem::temp_directory_path() / "banana-test-XXXXXX").string();
        char* made = ::mkdtemp(pattern.data());
        if (made == nullptr) throw std::runtime_error("mkdtemp failed");
        path_ = made;
    }
    ~TempDir() {
        std::error_code ignored;
        std::filesystem::remove_all(path_, ignored);
    }
    TempDir(const TempDir&) = delete;
    TempDir& operator=(const TempDir&) = delete;

    const std::string& path() const { return path_; }
    std::string join(const std::string& rel) const { return path_ + "/" + rel; }

    void write(const std::string& rel, const std::string& content) const {
        const std::filesystem::path full = join(rel);
        std::filesystem::create_directories(full.parent_path());
        std::ofstream out(full, std::ios::binary);
        out << content;
    }
    void mkdir(const std::string& rel) const {
        std::filesystem::create_directories(join(rel));
    }

private:
    std::string path_;
};

}  // namespace bt
