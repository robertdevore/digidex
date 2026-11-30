#!/usr/bin/env python3
"""Own disposable Cargo outputs; publish only successful release artifacts."""
import fcntl
import json
import os
from pathlib import Path
import re
import shutil
import signal
import subprocess
import sys
import tempfile
import time

sys.dont_write_bytecode = True
from install_release import app_info, present, require_executable


def run(command, root, env):
    process = subprocess.Popen(command, cwd=root, env=env, start_new_session=True)
    try:
        code = process.wait()
        if code:
            raise subprocess.CalledProcessError(code, command)
    except BaseException:
        try:
            os.killpg(process.pid, signal.SIGTERM)
        except ProcessLookupError:
            pass
        else:
            stop = time.monotonic() + 10
            while time.monotonic() < stop:
                process.poll()
                try:
                    os.killpg(process.pid, 0)
                except ProcessLookupError:
                    break
                except PermissionError:
                    # Darwin can deny the signal-zero probe as members exit.
                    # Check the group directly before deciding it is gone.
                    members = subprocess.run(
                        ['/bin/ps', '-axo', 'pgid=,stat='], capture_output=True, text=True, check=True
                    )
                    if not any(
                        group == str(process.pid) and not state.startswith('Z')
                        for group, state in (line.split() for line in members.stdout.splitlines())
                    ):
                        break
                time.sleep(0.05)
            else:
                try:
                    os.killpg(process.pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass
        process.wait()
        raise


RELEASE_OUTPUTS = ('digidex', 'digidex-desktop', 'bundle')


def validate_release(source, root, env):
    for name in RELEASE_OUTPUTS[:2]:
        require_executable(source / name)
    bundle = source / 'bundle'
    if bundle.is_symlink():
        raise ValueError(f'Release bundle must be a directory: {bundle}')
    info = app_info(bundle / 'macos/Digidex.app')
    tauri = json.loads((root / 'src-tauri/tauri.conf.json').read_text())
    package = json.loads((root / 'package.json').read_text())
    metadata = json.loads(subprocess.check_output(
        ['cargo', 'metadata', '--locked', '--no-deps', '--format-version', '1'], cwd=root, env=env
    ))
    versions = {item['name']: item['version'] for item in metadata['packages']}
    expected = tauri['version']
    if any(version != expected for version in (
        package['version'], info.get('CFBundleShortVersionString'),
        versions.get('digidex-cli'), versions.get('digidex-desktop'),
    )):
        raise ValueError('Package, Rust CLI/desktop, Tauri and application bundle versions must match')
    if (bundle / 'dmg').is_symlink():
        raise ValueError('Disk images must be inside the staged release bundle')
    images = list((bundle / 'dmg').glob('*.dmg'))
    if len(images) != 1 or images[0].is_symlink() or not images[0].is_file() or not images[0].stat().st_size:
        raise ValueError('Expected exactly one nonempty Digidex disk image')
    return images[0]


def publish(source, destination):
    for name in RELEASE_OUTPUTS:
        if not present(source / name):
            raise RuntimeError(f'Missing release output: {name}')
    backup = Path(tempfile.mkdtemp(prefix='.artifact-recovery-', dir=destination.parent))
    safe_to_remove = False
    try:
        for name in RELEASE_OUTPUTS:
            old = destination / name
            if present(old):
                os.replace(old, backup / name)
            os.replace(source / name, old)
        safe_to_remove = True
    except BaseException:
        try:
            # The filesystem records successful renames even if a signal arrived
            # before Python could update in-memory bookkeeping.
            for name in reversed(RELEASE_OUTPUTS):
                if not present(source / name):
                    os.replace(destination / name, source / name)
                if present(backup / name):
                    os.replace(backup / name, destination / name)
            safe_to_remove = True
        except BaseException as recovery_error:
            raise RuntimeError(f'Artifact recovery incomplete; previous files retained at {backup}') from recovery_error
        raise
    finally:
        if safe_to_remove:
            shutil.rmtree(backup)


def workflow(root, mode, args=(), runner=run):
    root = Path(root).resolve()
    target = root / 'target'
    target.mkdir(exist_ok=True)
    with (target / '.workflow.lock').open('a') as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            raise RuntimeError('Another managed build, verification or installation is active.')
        env = dict(os.environ, DIGIDEX_WORKFLOW_INNER='1')
        if mode in ('install', 'install-cli'):
            locks = Path.home() / 'Library/Application Support/Digidex'
            locks.mkdir(parents=True, exist_ok=True)
            with (locks / 'installer.lock').open('a') as installation_lock:
                try:
                    fcntl.flock(installation_lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
                except BlockingIOError:
                    raise RuntimeError('Another Digidex installation is active, possibly in another checkout.')
                runner([sys.executable, str(root / 'scripts/install_release.py'), mode, *args], Path.cwd(), env)
            return
        if mode not in ('package', 'verify', 'cargo'):
            raise ValueError('Expected package, verify, cargo, install or install-cli')
        triple = None
        if mode == 'cargo':
            if not args or args[0] not in ('test', 'check', 'clippy', 'fmt') or any(a.startswith('--target-dir') for a in args):
                raise ValueError('Managed cargo supports test/check/clippy/fmt without --target-dir')
        elif args:
            if mode != 'package' or len(args) != 2 or args[0] != '--target' or not re.fullmatch(r'[A-Za-z0-9_-]+', args[1]):
                raise ValueError('Supported package option: --target <Rust target triple>')
            triple = args[1]
        with tempfile.TemporaryDirectory(prefix='.build-', dir=target) as temporary:
            env['CARGO_TARGET_DIR'] = temporary
            if mode == 'cargo':
                runner(['cargo', *args], root, env)
                return
            if mode == 'verify':
                runner(['bash', 'scripts/verify.sh'], root, env)
                return
            config = json.loads((root / 'src-tauri/tauri.conf.json').read_text())
            env['MACOSX_DEPLOYMENT_TARGET'] = config['bundle']['macOS']['minimumSystemVersion']
            runner(['cargo', 'build', '--release', '--locked', '-p', 'digidex-cli', *args], root, env)
            runner(['npm', 'run', 'tauri', '--', 'build', *args, '--', '--locked'], root, env)
            source = Path(temporary) / (triple or '') / 'release'
            image = validate_release(source, root, env)
            runner(['/usr/bin/hdiutil', 'verify', str(image)], root, env)
            destination = target / (triple or '') / 'release'
            destination.mkdir(parents=True, exist_ok=True)
            publish(source, destination)
        print('Release artifacts retained; temporary Cargo caches removed.')


if __name__ == '__main__':
    def interrupted(_signal, _frame):
        raise KeyboardInterrupt
    signal.signal(signal.SIGTERM, interrupted)
    try:
        workflow(Path(__file__).resolve().parent.parent, sys.argv[1], sys.argv[2:])
    except (Exception, KeyboardInterrupt) as error:
        print(f'Workflow failed: {error}', file=sys.stderr)
        sys.exit(1)
