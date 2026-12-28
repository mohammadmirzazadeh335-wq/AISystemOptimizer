#!/bin/sh
# Proves that `make clean` removes only build output. It works in a temporary copy of the
# source tree, so the real checkout and the real venv are never touched.
set -eu
SRC=$(cd "$(dirname "$0")/.." && pwd)
T=$(mktemp -d "${TMPDIR:-/tmp}/banana-clean.XXXXXX")
trap 'rm -rf -- "$T"' EXIT
fail=0
ok()  { echo "PASS  $1"; }
bad() { echo "FAIL  $1"; fail=1; }

# Copy source files only. The real venv and build/ are excluded. The venv's bin/python is a
# symlink to the system interpreter, so writing through it would modify that interpreter.
mkdir -p "$T/native"
(cd "$SRC" && tar --exclude='./build' --exclude='./qml-smoke/.venv' -cf - .) \
  | (cd "$T/native" && tar -xf -)
cd "$T/native"

# Things that must survive: a venv, an ISO, user data, and generated config outside the tree.
mkdir -p qml-smoke/.venv/bin vm-state user-data
echo keep > qml-smoke/.venv/bin/python
echo keep > vm-state/bazzite.iso
echo keep > user-data/notes.txt
echo keep > "$T/config.env"

make -s all >/dev/null
[ -f build/libbanana.a ] && ok "build output created" || bad "build output created"

# 1. Unsafe BUILD values are refused and remove nothing.
for v in . .. / /tmp "build/../.." "a/b" "" "build.x"; do
  if make -s clean BUILD="$v" >/dev/null 2>&1; then bad "unsafe BUILD='$v' was accepted"; else ok "unsafe BUILD='$v' refused"; fi
done
if [ -f qml-smoke/.venv/bin/python ] && [ -f vm-state/bazzite.iso ] && [ -f user-data/notes.txt ] \
   && [ -f build/libbanana.a ]; then
  ok "refused values removed nothing"
else
  bad "refused values removed nothing"
fi

# 2. A normal clean removes build/ and nothing else.
make -s clean >/dev/null
[ ! -e build ] && ok "make clean removed build/" || bad "make clean removed build/"
[ -f qml-smoke/.venv/bin/python ] && ok "venv survived make clean" || bad "venv survived make clean"
[ -f vm-state/bazzite.iso ] && ok "ISO survived make clean" || bad "ISO survived make clean"
[ -f user-data/notes.txt ] && ok "user data survived make clean" || bad "user data survived make clean"
[ -f "$T/config.env" ] && ok "generated config outside the tree survived" \
  || bad "generated config outside the tree survived"

if [ "$fail" -eq 0 ]; then echo "clean safety: all checks passed"; exit 0; fi
echo "clean safety: FAILURES"; exit 1
