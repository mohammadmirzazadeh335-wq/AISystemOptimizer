#include "banana/fileio.hpp"

#include <algorithm>
#include <cerrno>
#include <cstring>
#include <fstream>
#include <sys/stat.h>
#include <dirent.h>

namespace banana::fs {

ReadResult read_file(const std::string& path, std::size_t max_bytes) {
    ReadResult result;
    struct stat info {};
    if (::stat(path.c_str(), &info) != 0) {
        if (errno == ENOENT || errno == ENOTDIR) {
            result.state = ReadResult::State::Missing;
        } else {
            result.state = ReadResult::State::Failed;
            result.error = std::string("stat failed: ") + std::strerror(errno);
        }
        return result;
    }
    if (S_ISDIR(info.st_mode)) {
        result.state = ReadResult::State::Failed;
        result.error = "path is a directory";
        return result;
    }
    // sysfs files report size 0 while still holding data, so read through the limit instead of
    // trusting st_size. One byte past the limit is enough to detect an oversized file.
    std::ifstream in(path, std::ios::binary);
    if (!in) {
        result.state = ReadResult::State::Failed;
        result.error = "cannot open file";
        return result;
    }
    std::string data;
    char chunk[4096];
    while (in.read(chunk, sizeof(chunk)) || in.gcount() > 0) {
        data.append(chunk, static_cast<std::size_t>(in.gcount()));
        if (data.size() > max_bytes) break;
    }
    if (in.bad()) {
        result.state = ReadResult::State::Failed;
        result.error = "read failed";
        return result;
    }
    if (data.size() > max_bytes) {
        result.state = ReadResult::State::Failed;
        result.error = "file larger than the allowed size";
        return result;
    }
    result.state = ReadResult::State::Ok;
    result.data = std::move(data);
    return result;
}

bool path_exists(const std::string& path) {
    struct stat info {};
    return ::stat(path.c_str(), &info) == 0;
}

bool is_directory(const std::string& path) {
    struct stat info {};
    return ::stat(path.c_str(), &info) == 0 && S_ISDIR(info.st_mode);
}

Listing list_directory(const std::string& path) {
    Listing listing;
    if (!is_directory(path)) {
        if (path_exists(path)) {
            listing.state = Listing::State::Failed;
            listing.error = "not a directory";
        }
        return listing;  // Missing by default
    }
    DIR* dir = ::opendir(path.c_str());
    if (dir == nullptr) {
        listing.state = Listing::State::Failed;
        listing.error = std::string("opendir failed: ") + std::strerror(errno);
        return listing;
    }
    while (dirent* entry = ::readdir(dir)) {
        std::string name = entry->d_name;
        if (name == "." || name == "..") continue;
        listing.names.push_back(name);
    }
    ::closedir(dir);
    std::sort(listing.names.begin(), listing.names.end());
    listing.state = Listing::State::Ok;
    return listing;
}

std::string join(const std::string& root, const std::string& absolute_path) {
    std::string base = root;
    while (!base.empty() && base.back() == '/') base.pop_back();
    return base + absolute_path;
}

}  // namespace banana::fs
