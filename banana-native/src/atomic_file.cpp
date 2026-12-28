#include "banana/atomic_file.hpp"

#include <cerrno>
#include <vector>
#include <cstring>
#include <fcntl.h>
#include <unistd.h>

namespace banana {

namespace {

std::string directory_of(const std::string& path) {
    const auto slash = path.find_last_of('/');
    if (slash == std::string::npos) return ".";
    if (slash == 0) return "/";
    return path.substr(0, slash);
}

WriteResult fail(const std::string& message, int fd_to_close, const std::string& temp) {
    if (fd_to_close >= 0) ::close(fd_to_close);
    if (!temp.empty()) ::unlink(temp.c_str());
    WriteResult result;
    result.error = message;
    return result;
}

}  // namespace

WriteResult write_file_atomic(const std::string& path, const std::string& content,
                              const WriteOptions& options) {
    std::string temp = path + ".tmp.XXXXXX";
    std::vector<char> buffer(temp.begin(), temp.end());
    buffer.push_back('\0');
    const int fd = ::mkstemp(buffer.data());
    if (fd < 0) return fail(std::string("cannot create temporary file: ") + std::strerror(errno), -1, "");
    temp.assign(buffer.data());

    std::size_t written = 0;
    while (written < content.size()) {
        const ssize_t n = ::write(fd, content.data() + written, content.size() - written);
        if (n < 0) {
            if (errno == EINTR) continue;
            return fail(std::string("write failed: ") + std::strerror(errno), fd, temp);
        }
        written += static_cast<std::size_t>(n);
    }
    if (::fsync(fd) != 0) return fail(std::string("fsync failed: ") + std::strerror(errno), fd, temp);
    if (::close(fd) != 0) return fail(std::string("close failed: ") + std::strerror(errno), -1, temp);

    if (options.fail_before_commit) return fail("simulated failure before commit", -1, temp);

    if (::rename(temp.c_str(), path.c_str()) != 0) {
        return fail(std::string("rename failed: ") + std::strerror(errno), -1, temp);
    }

    // The file is now in place. A directory sync failure means the rename may not survive a
    // crash, so it is reported as an error even though the new content is visible.
    const int dir_fd = ::open(directory_of(path).c_str(), O_RDONLY | O_DIRECTORY);
    if (dir_fd < 0) {
        WriteResult result;
        result.error = std::string("cannot open directory for sync: ") + std::strerror(errno);
        return result;
    }
    const int sync_result = ::fsync(dir_fd);
    ::close(dir_fd);
    WriteResult result;
    if (sync_result != 0) {
        result.error = std::string("directory sync failed: ") + std::strerror(errno);
        return result;
    }
    result.ok = true;
    return result;
}

}  // namespace banana
