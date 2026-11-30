# Releasing

```sh
npm ci
./scripts/verify.sh
npm run package
./scripts/install.sh
```

Outputs are `target/release/digidex`, `target/release/bundle/macos/Digidex.app`, and `target/release/bundle/dmg/*.dmg`. Both binaries use the minimum macOS version in the Tauri configuration and the committed Cargo lockfile. Packaging checks executable files, matching component versions, and disk image integrity before promotion. Set PATH to include `~/.local/bin`.

The development Mac is Intel (`x86_64-apple-darwin`), and the Intel package is tested locally. Cross-build Apple Silicon with `rustup target add aarch64-apple-darwin`, `npm run package -- --target aarch64-apple-darwin`. ARM outputs are under `target/aarch64-apple-darwin/release/`. Do not label an untested cross-build verified. Apple Developer signing/notarization requires user-provided credentials; local packaging does not imply notarized public distribution.

Run actual installed-app acceptance scenarios after packaging. Keep test profiles isolated. Record build hashes, application size, native dependencies, tests and benchmark outputs. Never ship a development-server-dependent bundle.

Keep generated Kujo workflow state and logs local. Record release verification
summaries in `docs/` and keep the reproducible release scripts under `scripts/`.

## Automatic cleanup

`npm run package` builds both the CLI and desktop in its own temporary Cargo
output directory. Only successful executables and bundles are published to the
usual target/release (or target/<triple>/release) paths. Previous release artifacts
are restored if promotion fails. Build caches are removed on success, ordinary
failure, Ctrl+C or SIGTERM, after the child process group stops. `scripts/verify.sh`
also uses a disposable Cargo directory. This trades repeat compilation time for
bounded disk use. Both workflows and installation share a nonblocking project
lock. Full and standalone CLI installations also share a user-wide lock across checkouts. A second managed operation fails clearly instead of racing cleanup.

The installer stages both files before changing an existing installation. If CLI
placement fails after the app swap, it restores the previous app. It requires
`--replace` for existing installations and rejects unrelated app bundles,
symbolic-link destinations, and incompatible destination types.

Successful installation prunes recognized older Digidex rollback directories,
keeping the current rollback and any copy listed as open by a process. Unknown,
partial, symlinked or foreign app directories are preserved. If the current user’s open-file inventory
fails, pruning is skipped with a warning. Restart the app before the next install
to allow an older in-use copy to be reclaimed.

`node_modules` remains one reusable dependency tree, and Vite replaces `dist` on
build; these do not accumulate per release. The workflows do not delete dependencies
under development servers, global Cargo/npm caches, user databases or other
repositories. Raw cargo/tauri commands bypass this managed lifecycle. SIGKILL or a
power loss cannot run cleanup; a leftover target/.build-* directory requires review
for surviving processes before removal. Restore dependencies with `npm ci` after
manual dependency cleanup. Python3 is required by the managed workflows.

For a scoped Cargo check with automatic cache disposal, use
`python3 scripts/build-workflow.py cargo test --release -p digidex-core`.
This helper also supports check/clippy/fmt. Failed artifact rollback retains a
`.artifact-recovery-*` directory beside the release directory and reports its
path; inspect it before removal. No recovery copy is discarded after a failed
restoration.
