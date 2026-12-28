// Minimal test harness: no external dependencies, so it builds with g++ and make only.
#pragma once

#include <functional>
#include <iostream>
#include <string>
#include <vector>

namespace bt {

struct Case {
    std::string name;
    std::function<void()> body;
};

std::vector<Case>& registry();
int& failures();

struct Registrar {
    Registrar(const char* name, std::function<void()> body) {
        registry().push_back({name, std::move(body)});
    }
};

// Thrown by CHECK so one failing check stops only its own test case.
struct Abort {};

void report_failure(const char* file, int line, const std::string& message);

}  // namespace bt

#define BT_CONCAT_INNER(a, b) a##b
#define BT_CONCAT(a, b) BT_CONCAT_INNER(a, b)

#define TEST_CASE(name)                                                       \
    static void BT_CONCAT(bt_case_, __LINE__)();                              \
    static bt::Registrar BT_CONCAT(bt_reg_, __LINE__)(name, BT_CONCAT(bt_case_, __LINE__)); \
    static void BT_CONCAT(bt_case_, __LINE__)()

#define CHECK(cond)                                                    \
    do {                                                               \
        if (!(cond)) {                                                 \
            bt::report_failure(__FILE__, __LINE__, "CHECK(" #cond ")"); \
            throw bt::Abort{};                                         \
        }                                                              \
    } while (0)

#define CHECK_EQ(actual, expected)                                                       \
    do {                                                                                 \
        const auto bt_a = (actual);                                                      \
        const auto bt_e = (expected);                                                    \
        if (!(bt_a == bt_e)) {                                                           \
            std::string bt_msg = std::string("CHECK_EQ(" #actual ", " #expected ")");    \
            bt::report_failure(__FILE__, __LINE__, bt_msg);                              \
            throw bt::Abort{};                                                           \
        }                                                                                \
    } while (0)
