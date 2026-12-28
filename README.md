# Digidex

[![Version](https://img.shields.io/badge/version-0.1.0-black)](https://github.com/robertdevore/digidex/releases/tag/v0.1.0)
[![Platform](https://img.shields.io/badge/platform-macOS-lightgrey)](#install)
[![Built with Rust](https://img.shields.io/badge/built%20with-Rust-white.svg)](https://www.rust-lang.org/)

Digidex helps you keep track of who you know, what you discussed, and what
you promised to do next. It stores your records on your Mac.

- Keep dossiers on people, organizations, and products. Add contact details,
  communication history, and follow-up dates.
- Connect records, attach evidence, and trace introductions in the network view.
- Review proposed changes before they enter your records. Use briefings to see
  what needs attention.

## See Digidex in action

Find a contact, pick up a conversation, and see who’s connected in 31 seconds.

https://github.com/user-attachments/assets/3423f200-19ae-40c2-b729-35ce01d705e2

## Install

Download the DMG for your Mac from the [release page](https://github.com/robertdevore/digidex/releases/tag/v0.1.0).
Open the disk image and drag Digidex to Applications. Digidex requires macOS 12
or later. The release notes list the available builds and their signing status.

Start with the [user guide](HOW_TO.md). You can also open **Help** inside
Digidex or find it with Cmd+K.

## Build from source

You need the Xcode Command Line Tools, current stable Rust, Python 3, and
Node.js 22.22.2+, 24.15+, or 26+ with npm. Tauri requires Rust 1.92 or later.

```sh
npm ci
./scripts/verify.sh
npm run package
./scripts/install.sh
```

The desktop uses Rust, Tauri, React, and SQLite. The standalone Rust CLI runs
without Node.js or the desktop app. See the [CLI guide](CLI.md) and the
[local API guide](API.md).

Digidex stores its database at
`~/Library/Application Support/Digidex/data/digidex.db`. New profiles start
empty. Use `DIGIDEX_PROFILE` or the CLI's `--profile` option to work in a
separate profile. See [backup and recovery](BACKUP_RECOVERY.md).
