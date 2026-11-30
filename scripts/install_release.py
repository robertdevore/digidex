#!/usr/bin/env python3
"""Stage a Digidex installation and preserve the previous app on failure."""
import argparse
import os
from pathlib import Path
import plistlib
import shutil
import signal
import subprocess
import sys
import tempfile


def present(path):
    return path.exists() or path.is_symlink()


def require_executable(path):
    if path.is_symlink() or not path.is_file() or not os.access(path, os.X_OK):
        raise ValueError(f'Expected a regular executable: {path}')


def app_info(app):
    if app.is_symlink() or not app.is_dir():
        raise ValueError(f'Expected a Digidex application directory: {app}')
    info_path = app / 'Contents/Info.plist'
    if any(path.is_symlink() for path in (info_path, app / 'Contents', app / 'Contents/MacOS')):
        raise ValueError(f'Unexpected symbolic link inside the application bundle: {app}')
    with info_path.open('rb') as file:
        info = plistlib.load(file)
    executable = info.get('CFBundleExecutable') if isinstance(info, dict) else None
    if (not isinstance(executable, str) or executable in ('', '.', '..')
            or Path(executable).name != executable
            or info.get('CFBundleIdentifier') != 'com.digidex.app'):
        raise ValueError(f'Unexpected Digidex bundle metadata: {app}')
    require_executable(app / 'Contents/MacOS' / executable)
    return info


def check_destinations(cli, app, replace):
    if not replace and (present(cli) or (app is not None and present(app))):
        raise ValueError('Installation exists. Inspect it, then explicitly use --replace.')
    if present(cli) and (cli.is_symlink() or not cli.is_file()):
        raise ValueError(f'Expected a regular CLI destination: {cli}')
    if app is not None and present(app):
        app_info(app)


def copy_app(source, destination):
    subprocess.run(['/usr/bin/ditto', source, destination], check=True)


def install(cli_source, cli, replace=False, app_source=None, app=None, copier=copy_app):
    cli_source = cli_source.resolve(strict=True)
    require_executable(cli_source)
    if app_source is not None:
        app_info(app_source)
    check_destinations(cli, app, replace)
    cli.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='.digidex-cli-', dir=cli.parent) as temporary:
        staged_cli = Path(temporary) / 'digidex'
        shutil.copyfile(cli_source, staged_cli)
        staged_cli.chmod(0o755)
        if app is None:
            os.replace(staged_cli, cli)
            return None

        staging = Path(tempfile.mkdtemp(prefix='.digidex-install.', dir=app.parent))
        staged_app = staging / app.name
        previous = staging / 'Previous-Digidex.app'
        keep_staging = False
        staged_ready = False
        try:
            copier(app_source, staged_app)
            app_info(staged_app)
            staged_ready = True
            if present(app):
                os.replace(app, previous)
            os.replace(staged_app, app)
            os.replace(staged_cli, cli)
            keep_staging = previous.is_dir()
        except BaseException:
            try:
                if staged_ready and present(staged_cli):
                    # A successful rename can be followed immediately by interruption.
                    if not present(staged_app) and present(app):
                        os.replace(app, staged_app)
                    if present(previous):
                        os.replace(previous, app)
                else:
                    keep_staging = present(previous)
            except BaseException as recovery_error:
                keep_staging = True
                raise RuntimeError(f'App rollback incomplete. Recovery files remain at {staging}') from recovery_error
            raise
        finally:
            if not keep_staging:
                shutil.rmtree(staging)
        return staging if keep_staging else None


def add_shortcut(cli, shortcut):
    if not shortcut.parent.is_dir() or not os.access(shortcut.parent, os.W_OK):
        return
    try:
        shortcut.symlink_to(cli)
    except FileExistsError:
        pass
    except OSError as error:
        print(f'CLI installed. Could not create shortcut {shortcut}: {error}', file=sys.stderr)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('mode', choices=('install', 'install-cli'))
    parser.add_argument('--replace', action='store_true')
    parser.add_argument('binary', nargs='?', type=Path)
    args = parser.parse_intermixed_args()
    if args.mode == 'install' and args.binary is not None:
        parser.error('a binary path is supported only for standalone CLI installation')
    root = Path(__file__).resolve().parents[1]
    release = root / 'target/release'
    cli_source = args.binary if args.binary is not None else release / 'digidex'
    cli = Path.home() / '.local/bin/digidex'
    app = Path('/Applications/Digidex.app') if args.mode == 'install' else None
    app_source = release / 'bundle/macos/Digidex.app' if app is not None else None
    recovery = install(cli_source, cli, args.replace, app_source, app)
    add_shortcut(cli, Path('/usr/local/bin/digidex'))
    print(f'Installed {app} and {cli}' if app is not None else f'Installed {cli}')
    if app is not None:
        if recovery is not None:
            print(f'Prior installation retained at {recovery / "Previous-Digidex.app"}')
        result = subprocess.run([sys.executable, root / 'scripts/prune-installations.py', recovery or app])
        if result.returncode:
            print('Installation succeeded. Rollback cleanup did not complete.', file=sys.stderr)


if __name__ == '__main__':
    def interrupted(_signal, _frame):
        raise KeyboardInterrupt

    signal.signal(signal.SIGTERM, interrupted)
    try:
        main()
    except (Exception, KeyboardInterrupt) as error:
        print(f'Installation failed: {error}', file=sys.stderr)
        sys.exit(1)
