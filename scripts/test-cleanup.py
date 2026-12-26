#!/usr/bin/env python3
import importlib.util
import json
import os
from pathlib import Path
import plistlib
import shutil
import signal
import tempfile
import sys
import subprocess
import unittest
from unittest.mock import patch


def load(name):
    spec = importlib.util.spec_from_file_location(name, Path(__file__).with_name(name + '.py'))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


sys.dont_write_bytecode = True
build = load('build-workflow')
cleanup = load('prune-installations')
installer = load('install_release')


class Workflows(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        (self.root / 'src-tauri').mkdir()
        (self.root / 'src-tauri/tauri.conf.json').write_text(
            '{"version":"0.1.0","bundle":{"macOS":{"minimumSystemVersion":"12.0"}}}'
        )
        (self.root / 'package.json').write_text('{"version":"0.1.0"}')
        metadata = {'packages': [{'name': name, 'version': '0.1.0'}
                                 for name in ('digidex-cli', 'digidex-desktop')]}
        self.addCleanup(patch.stopall)
        patch.object(build.subprocess, 'check_output', return_value=json.dumps(metadata)).start()

    def executable(self, path, text):
        path.write_text(text)
        path.chmod(0o755)

    def app(self, path, text, identifier='com.digidex.app', version='0.1.0'):
        contents = path / 'Contents'
        (contents / 'MacOS').mkdir(parents=True)
        (contents / 'Info.plist').write_bytes(plistlib.dumps({
            'CFBundleIdentifier': identifier, 'CFBundleExecutable': 'digidex-desktop',
            'CFBundleShortVersionString': version,
        }))
        self.executable(contents / 'MacOS/digidex-desktop', text)
        return contents / 'MacOS/digidex-desktop'

    def outputs(self, path, text='new'):
        path.mkdir(parents=True, exist_ok=True)
        for name in ('digidex', 'digidex-desktop'):
            self.executable(path / name, text)
        self.app(path / 'bundle/macos/Digidex.app', text)
        (path / 'bundle/dmg').mkdir()
        (path / 'bundle/dmg/Digidex.dmg').write_text(text)
        (path / 'bundle/app').write_text(text)

    def test_success_retains_outputs_not_caches(self):
        commands = []
        def runner(command, root, env):
            commands.append(command)
            self.assertEqual(env['MACOSX_DEPLOYMENT_TARGET'], '12.0')
            target = Path(env['CARGO_TARGET_DIR'])
            (target / 'cache').write_text('cache')
            if command[0] == 'npm':
                self.outputs(target / 'release')
        build.workflow(self.root, 'package', runner=runner)
        self.assertEqual((self.root / 'target/release/digidex').read_text(), 'new')
        self.assertEqual(list((self.root / 'target').glob('.build-*')), [])
        self.assertIn('--locked', commands[0])
        self.assertEqual(commands[0][-2:], ['--', '--locked'])
        self.assertIn('--locked', commands[1])
        self.assertEqual(commands[2][:2], ['/usr/bin/hdiutil', 'verify'])

    def test_failed_and_interrupted_builds_preserve_existing_release(self):
        self.outputs(self.root / 'target/release', 'old')
        for error in (RuntimeError('failed'), KeyboardInterrupt()):
            def runner(*args):
                raise error
            with self.assertRaises(type(error)):
                build.workflow(self.root, 'package', runner=runner)
            self.assertEqual(list((self.root / 'target').glob('.build-*')), [])
            self.assertEqual((self.root / 'target/release/digidex').read_text(), 'old')

    def test_interruption_terminates_child_before_cleanup(self):
        original = subprocess.Popen
        children = []
        def spawn(*args, **kwargs):
            process = original(*args, **kwargs)
            children.append(process)
            wait = process.wait
            first = True
            def interrupted_wait(*args, **kwargs):
                nonlocal first
                if first:
                    first = False
                    raise KeyboardInterrupt
                return wait(*args, **kwargs)
            process.wait = interrupted_wait
            return process
        with patch.object(build.subprocess, 'Popen', spawn), self.assertRaises(KeyboardInterrupt):
            build.run([sys.executable, '-c', 'import time; time.sleep(60)'], self.root, os.environ.copy())
        self.assertIsNotNone(children[0].poll())

    def test_failed_leader_still_waits_for_its_process_group(self):
        original = subprocess.Popen
        calls = []
        def spawn(*args, **kwargs):
            return original([sys.executable, '-c', 'raise SystemExit(9)'], **kwargs)
        def killpg(pid, sig):
            calls.append(sig)
            if sig == 0 and calls.count(0) == 2:
                raise ProcessLookupError
        with patch.object(build.subprocess, 'Popen', spawn), patch.object(build.os, 'killpg', killpg):
            with self.assertRaises(subprocess.CalledProcessError):
                build.run(['unused'], self.root, os.environ.copy())
        self.assertEqual(calls, [signal.SIGTERM, 0, 0])

    def test_verify_uses_disposable_target(self):
        seen = []
        build.workflow(self.root, 'verify', runner=lambda cmd, root, env: seen.append(env['CARGO_TARGET_DIR']))
        self.assertFalse(Path(seen[0]).exists())

    def test_scoped_cargo_checks_are_disposable(self):
        seen = []
        build.workflow(self.root, 'cargo', ['test', '--release'], runner=lambda cmd, root, env: seen.append((cmd, env['CARGO_TARGET_DIR'])))
        self.assertEqual(seen[0][0], ['cargo', 'test', '--release'])
        self.assertFalse(Path(seen[0][1]).exists())
        with self.assertRaises(ValueError):
            build.workflow(self.root, 'cargo', ['test', '--target-dir', '/tmp/elsewhere'])

    def test_concurrent_workflow_rejected(self):
        def runner(*args):
            with self.assertRaisesRegex(RuntimeError, 'active'):
                build.workflow(self.root, 'verify', runner=lambda *args: None)
        build.workflow(self.root, 'verify', runner=runner)

    def test_installations_in_different_checkouts_share_a_lock(self):
        other = self.root / 'other'
        other.mkdir()
        def runner(*args):
            with self.assertRaisesRegex(RuntimeError, 'Another Digidex installation'):
                build.workflow(other, 'install-cli', runner=lambda *args: None)
        with patch.object(build.Path, 'home', return_value=self.root):
            build.workflow(self.root, 'install', runner=runner)

    def test_cross_target_and_missing_outputs(self):
        triple = 'aarch64-apple-darwin'
        def runner(command, root, env):
            if command[0] == 'npm':
                self.outputs(Path(env['CARGO_TARGET_DIR']) / triple / 'release')
        build.workflow(self.root, 'package', ['--target', triple], runner=runner)
        self.assertTrue((self.root / 'target' / triple / 'release/bundle/app').exists())
        with self.assertRaisesRegex(ValueError, 'Expected a regular executable'):
            build.workflow(self.root, 'package', runner=lambda *args: None)
        with self.assertRaises(ValueError):
            build.workflow(self.root, 'package', ['--target', '../bad'])

    def test_promotion_failure_restores_all_previous_artifacts(self):
        source, destination = self.root / 'new/release', self.root / 'existing'
        self.outputs(source)
        self.outputs(destination, 'old')
        original = os.replace
        def replace(a, b):
            if a == source / 'bundle':
                raise OSError('promotion failed')
            return original(a, b)
        with patch.object(build.os, 'replace', replace), self.assertRaises(OSError):
            build.publish(source, destination)
        self.assertEqual((destination / 'digidex').read_text(), 'old')
        self.assertEqual((destination / 'digidex-desktop').read_text(), 'old')
        self.assertEqual((destination / 'bundle/app').read_text(), 'old')

    def test_interrupt_after_archiving_an_artifact_recovers_previous_release(self):
        source, destination = self.root / 'new/release', self.root / 'existing'
        self.outputs(source)
        self.outputs(destination, 'old')
        original = os.replace
        def replace(a, b):
            original(a, b)
            if a == destination / 'digidex' and b.parent != source:
                raise KeyboardInterrupt
        with patch.object(build.os, 'replace', replace), self.assertRaises(KeyboardInterrupt):
            build.publish(source, destination)
        self.assertEqual((destination / 'digidex').read_text(), 'old')
        self.assertEqual((source / 'digidex').read_text(), 'new')

    def test_invalid_package_leaves_previous_release_untouched(self):
        release = self.root / 'target/release'
        self.outputs(release, 'old')
        for fault in ('version', 'missing image', 'invalid image'):
            def runner(command, root, env):
                candidate = Path(env['CARGO_TARGET_DIR']) / 'release'
                if command[0] == 'npm':
                    self.outputs(candidate)
                    if fault == 'version':
                        info_path = candidate / 'bundle/macos/Digidex.app/Contents/Info.plist'
                        info = plistlib.loads(info_path.read_bytes())
                        info['CFBundleShortVersionString'] = '0.2.0'
                        info_path.write_bytes(plistlib.dumps(info))
                    if fault == 'missing image':
                        (candidate / 'bundle/dmg/Digidex.dmg').unlink()
                if command[0] == '/usr/bin/hdiutil':
                    raise subprocess.CalledProcessError(1, command)
            with self.assertRaises((ValueError, subprocess.CalledProcessError)):
                build.workflow(self.root, 'package', runner=runner)
            self.assertEqual((release / 'digidex').read_text(), 'old')

    def test_failed_recovery_keeps_backup_outside_disposable_build(self):
        source, destination = self.root / 'temporary/release', self.root / 'existing'
        self.outputs(source)
        self.outputs(destination, 'old')
        original = os.replace
        def replace(a, b):
            if a == source / 'bundle' or '.artifact-recovery-' in str(a):
                raise OSError('disk failure')
            return original(a, b)
        with patch.object(build.os, 'replace', replace), self.assertRaisesRegex(RuntimeError, 'retained at'):
            build.publish(source, destination)
        backups = list(self.root.glob('.artifact-recovery-*'))
        self.assertEqual(len(backups), 1)
        self.assertEqual((backups[0] / 'digidex').read_text(), 'old')

    def installation(self, name, identifier='com.digidex.app'):
        directory = self.root / ('.digidex-install.' + name)
        contents = directory / 'Previous-Digidex.app/Contents'
        contents.mkdir(parents=True)
        (contents / 'Info.plist').write_bytes(plistlib.dumps({'CFBundleIdentifier': identifier}))
        return directory

    def test_retains_current_in_use_and_unrecognized_copies(self):
        current, active, old = [self.installation(n) for n in ('current', 'active', 'old')]
        unrelated = self.installation('other', 'com.other.app')
        partial = self.installation('partial')
        (partial / 'unknown.txt').write_text('preserve')
        malformed = self.installation('malformed')
        (malformed / 'Previous-Digidex.app/Contents/Info.plist').write_bytes(plistlib.dumps([]))
        link = self.root / '.digidex-install.link'
        link.symlink_to(old, target_is_directory=True)
        stray = self.root / '.digidex-install.note'
        stray.write_text('not an installation')
        removed = cleanup.prune(self.root, current, [str(active / 'Previous-Digidex.app/Contents/MacOS/app')])
        self.assertEqual(removed, [str(old)])
        for path in (current, active, unrelated, partial, malformed):
            self.assertTrue(path.exists())
        self.assertTrue(link.is_symlink())
        self.assertEqual(stray.read_text(), 'not an installation')

    def test_install_rolls_back_app_when_cli_promotion_fails(self):
        source, app = self.root / 'source.app', self.root / 'Digidex.app'
        self.app(source, 'new app')
        installed = self.app(app, 'old app')
        cli_source, cli = self.root / 'source-cli', self.root / 'digidex'
        self.executable(cli_source, 'new cli')
        self.executable(cli, 'old cli')
        original = os.replace
        def replace(a, b):
            if b == cli:
                raise OSError('CLI promotion failed')
            original(a, b)
        with patch.object(installer.os, 'replace', replace), self.assertRaises(OSError):
            installer.install(cli_source, cli, True, source, app, shutil.copytree)
        self.assertEqual(installed.read_text(), 'old app')
        self.assertEqual(cli.read_text(), 'old cli')
        self.assertEqual(list(self.root.glob('.digidex-install.*')), [])
        self.assertEqual(list(self.root.glob('.digidex-cli-*')), [])
        rollback = installer.install(cli_source, cli, True, source, app, shutil.copytree)
        self.assertEqual(installed.read_text(), 'new app')
        self.assertEqual(cli.read_text(), 'new cli')
        self.assertEqual((rollback / 'Previous-Digidex.app/Contents/MacOS/digidex-desktop').read_text(), 'old app')

    def test_install_staging_failure_does_not_move_existing_app(self):
        source, app = self.root / 'source.app', self.root / 'Digidex.app'
        self.app(source, 'new app')
        installed = self.app(app, 'old app')
        cli_source, cli = self.root / 'source-cli', self.root / 'digidex'
        self.executable(cli_source, 'new cli')
        def fail(*args):
            raise OSError('copy failed')
        with self.assertRaises(OSError):
            installer.install(cli_source, cli, True, source, app, fail)
        self.assertEqual(installed.read_text(), 'old app')
        self.assertFalse(cli.exists())

    def test_install_refuses_unrelated_app_and_occupied_cli_special_paths(self):
        source, app = self.root / 'source.app', self.root / 'Digidex.app'
        self.app(source, 'new app')
        installed = self.app(app, 'unrelated', identifier='com.other.app')
        cli_source, cli = self.root / 'source-cli', self.root / 'digidex'
        self.executable(cli_source, 'new cli')
        with self.assertRaisesRegex(ValueError, 'metadata'):
            installer.install(cli_source, cli, True, source, app, shutil.copytree)
        self.assertEqual(installed.read_text(), 'unrelated')
        cli.mkdir()
        with self.assertRaises(ValueError):
            installer.install(cli_source, cli, True)
        cli.rmdir()
        cli.symlink_to(self.root / 'absent')
        with self.assertRaises(ValueError):
            installer.install(cli_source, cli, True)
        self.assertTrue(cli.is_symlink())
        cli.unlink()
        cli.write_text('former CLI with lost executable permission')
        side_file = self.root / 'digidex.next'
        side_file.write_text('preserve')
        installer.install(cli_source, cli, True)
        self.assertEqual(cli.read_text(), 'new cli')
        self.assertEqual(side_file.read_text(), 'preserve')


if __name__ == '__main__':
    unittest.main()
