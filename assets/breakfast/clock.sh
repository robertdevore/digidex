#!/bin/bash
set -eu
cd "$1"
cp "$2/breakfast.blood" src/examples/flagship/breakfast.blood
./scripts/bloodshot build breakfast
./target/breakfast 2> "$2/poses.log"
grep '^pose ' "$2/poses.log" | cut -d' ' -f2- > "$2/poses.txt"
test "$(wc -l < "$2/poses.txt")" -eq 120
