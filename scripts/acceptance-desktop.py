#!/usr/bin/env python3
"""Verify macOS frontend readiness and API port binding in an isolated profile."""
import argparse
import http.client
import json
import os
import pathlib
import socket
import subprocess
import tempfile
import time

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--app', type=pathlib.Path, default='/Applications/Digidex.app/Contents/MacOS/digidex-desktop')
parser.add_argument('--cli', type=pathlib.Path, default=pathlib.Path.home() / '.local/bin/digidex')
args = parser.parse_args()
app = args.app.expanduser().resolve()
cli = args.cli.expanduser().resolve()
with tempfile.TemporaryDirectory(prefix='digidex-desktop-acceptance-') as temp:
    root = pathlib.Path(temp)
    profile = root / 'profile'
    with socket.socket() as probe:
        probe.bind(('127.0.0.1', 0))
        port = probe.getsockname()[1]
    for key, value in [('api_port', port), ('api_enabled', True)]:
        request = root / 'request.json'
        request.write_text(json.dumps({'action': 'settings_set', 'args': {'key': key, 'value': value}}))
        subprocess.run([str(cli), '--profile', str(profile), 'command', '--input', str(request)], capture_output=True, check=True)
    receipt = root / 'ready.json'
    env = os.environ.copy()
    env.update(DIGIDEX_PROFILE=str(profile), DIGIDEX_STARTUP_RECEIPT=str(receipt), PATH='/usr/bin:/bin:/usr/sbin:/sbin')
    with (root / 'stderr.log').open('w+') as stderr:
        process = subprocess.Popen([str(app)], env=env, stdout=subprocess.DEVNULL, stderr=stderr)
        try:
            deadline = time.monotonic() + 30
            while not receipt.exists() and time.monotonic() < deadline and process.poll() is None:
                time.sleep(.02)
            assert receipt.exists(), f'Packaged app did not become ready (exit {process.poll()})'
            connection = http.client.HTTPConnection('127.0.0.1', port, timeout=3)
            try:
                connection.request('POST', '/v1/command', json.dumps({'action': 'status'}))
                response = connection.getresponse()
                body = json.loads(response.read())
                assert response.status == 403 and body['error']['code'] == 'forbidden'
            finally:
                connection.close()
            print(json.dumps({'passed': True, 'configured_port': port, 'unauthenticated_status': response.status, 'system_only_PATH': True, 'isolated_profile': True, 'readiness': json.loads(receipt.read_text()), 'scope': 'Packaged readiness and port binding; no visual assertion'}, indent=2))
        finally:
            if process.poll() is None:
                process.terminate()
            process.wait(timeout=10)
