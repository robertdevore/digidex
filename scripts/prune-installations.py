#!/usr/bin/env python3
"""Retain the current rollback and any app still opened by a process."""
import os
from pathlib import Path
import plistlib
import shutil
import subprocess
import sys


def prune(applications, keep, opened):
    removed = []
    for directory in Path(applications).glob('.digidex-install.*'):
        if directory == Path(keep) or directory.is_symlink() or not directory.is_dir() or directory.stat().st_uid != os.getuid():
            continue
        if any(str(directory) + '/' in path for path in opened):
            continue
        if sorted(p.name for p in directory.iterdir()) != ['Previous-Digidex.app']:
            continue
        app = directory / 'Previous-Digidex.app'
        if app.is_symlink():
            continue
        try:
            with (app / 'Contents/Info.plist').open('rb') as file:
                info = plistlib.load(file)
                if not isinstance(info, dict) or info.get('CFBundleIdentifier') != 'com.digidex.app':
                    continue
        except (OSError, ValueError, plistlib.InvalidFileException):
            continue
        shutil.rmtree(directory)
        removed.append(str(directory))
    return removed


if __name__ == '__main__':
    # An unreadable process inventory must never authorize deleting old apps.
    result = subprocess.run(['/usr/sbin/lsof', '-n', '-P', '-u', str(os.getuid()), '-F', 'n'], capture_output=True, text=True)
    if result.returncode != 0 or result.stderr:
        print('Rollback cleanup skipped: could not obtain a complete open-file inventory.', file=sys.stderr)
    else:
        removed = prune('/Applications', sys.argv[1], result.stdout.splitlines())
        print(f'Removed {len(removed)} superseded app copies; retained current/in-use rollback copies.')
