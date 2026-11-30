#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ "${DIGIDEX_WORKFLOW_INNER:-}" != 1 ]]; then
  exec python3 scripts/build-workflow.py verify
fi
python3 scripts/test-cleanup.py
cargo fmt --all -- --check
cargo test --locked --release --workspace
cargo build --locked --release -p digidex-cli
python3 scripts/acceptance-cli.py "$CARGO_TARGET_DIR/release/digidex"
python3 scripts/acceptance-api.py "$CARGO_TARGET_DIR/release/digidex"
python3 scripts/acceptance-hardening.py "$CARGO_TARGET_DIR/release/digidex"
npm test
npm run build
git diff --check
