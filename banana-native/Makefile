# Banana native core (Stage 3.1a). Needs only g++ (C++17) and make. No Qt, no downloads.
#
#   make test      build the library and tests, then run the tests
#   make report    build banana-hwreport
#   make clean

CXX      ?= g++
CXXFLAGS ?= -std=c++17 -O2 -Wall -Wextra -Wpedantic -Werror
CPPFLAGS += -Iinclude
ROOT     := $(abspath .)
BUILD    := build

LIB_SRCS := $(wildcard src/*.cpp)
LIB_OBJS := $(patsubst src/%.cpp,$(BUILD)/src/%.o,$(LIB_SRCS))
LIB      := $(BUILD)/libbanana.a

TEST_SRCS := $(wildcard tests/*.cpp)
TEST_OBJS := $(patsubst tests/%.cpp,$(BUILD)/tests/%.o,$(TEST_SRCS))
TEST_BIN  := $(BUILD)/banana_tests

TOOL_BIN  := $(BUILD)/banana-hwreport

# Test code finds the committed fixture trees through this path.
TEST_DEFS := -DBANANA_FIXTURE_DIR='"$(ROOT)/tests/fixtures"' -DBANANA_GOLDEN_DIR='"$(ROOT)/tests/golden"'

.PHONY: all test report clean

all: $(LIB) $(TOOL_BIN)

report: $(TOOL_BIN)

$(BUILD)/src/%.o: src/%.cpp $(wildcard include/banana/*.hpp)
	@mkdir -p $(dir $@)
	$(CXX) $(CXXFLAGS) $(CPPFLAGS) -c $< -o $@

$(BUILD)/tests/%.o: tests/%.cpp $(wildcard include/banana/*.hpp) tests/testing.hpp
	@mkdir -p $(dir $@)
	$(CXX) $(CXXFLAGS) $(CPPFLAGS) $(TEST_DEFS) -c $< -o $@

$(LIB): $(LIB_OBJS)
	ar rcs $@ $^

$(BUILD)/tools/%.o: tools/%.cpp $(wildcard include/banana/*.hpp)
	@mkdir -p $(dir $@)
	$(CXX) $(CXXFLAGS) $(CPPFLAGS) -c $< -o $@

$(TOOL_BIN): $(BUILD)/tools/hwreport.o $(LIB)
	$(CXX) $(CXXFLAGS) $^ -o $@

$(TEST_BIN): $(TEST_OBJS) $(LIB)
	$(CXX) $(CXXFLAGS) $^ -o $@

test: $(TEST_BIN)
	./$(TEST_BIN)

clean:
	rm -rf $(BUILD)
