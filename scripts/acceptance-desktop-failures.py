#!/usr/bin/env python3
"""Verify desktop availability when optional services fail to start."""
import argparse
import json,os,pathlib,socket,subprocess,tempfile,time
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--app', type=pathlib.Path, default='/Applications/Digidex.app/Contents/MacOS/digidex-desktop')
parser.add_argument('--cli', type=pathlib.Path, default=pathlib.Path.home() / '.local/bin/digidex')
args = parser.parse_args()
app = args.app.expanduser().resolve()
cli = args.cli.expanduser().resolve()
results=[]
for scenario in ['occupied_api_port','blocked_backup_directory']:
    with tempfile.TemporaryDirectory(prefix='digidex-optional-services-') as temp:
        root=pathlib.Path(temp);profile=root/'profile';request=root/'request.json'
        base=[str(cli),'--profile',str(profile)]
        subprocess.run(base+['status'],capture_output=True,check=True)
        def command(action,args):
            request.write_text(json.dumps({'action':action,'args':args}))
            return json.loads(subprocess.check_output(base+['command','--input',str(request)],text=True))
        with socket.socket() as occupied:
            occupied.bind(('127.0.0.1',0));occupied.listen()
            if scenario=='occupied_api_port':
                command('settings_set',{'key':'api_port','value':occupied.getsockname()[1]})
                command('settings_set',{'key':'api_enabled','value':True})
            else:
                (profile/'backups').write_text('Synthetic fault: directory blocked')
            receipt=root/'ready.json';env=os.environ.copy()
            env.update(DIGIDEX_PROFILE=str(profile),DIGIDEX_STARTUP_RECEIPT=str(receipt),PATH='/usr/bin:/bin:/usr/sbin:/sbin')
            with (root/'stderr.log').open('w+') as stderr:
                process=subprocess.Popen([app],env=env,stdout=subprocess.DEVNULL,stderr=stderr)
                try:
                    deadline=time.monotonic()+30
                    while not receipt.exists() and process.poll() is None and time.monotonic()<deadline:
                        time.sleep(.02)
                    assert receipt.exists(),f'{scenario}: app failed before readiness, exit {process.poll()}'
                    assert process.poll() is None
                    created=command('mutate',{'record':{'kind':'person','name':'Isolated availability fixture'}})
                    assert created['ok'] and created['data']['revision']==1
                    assert command('show',{'id':created['data']['id']})['data']['name']=='Isolated availability fixture'
                    results.append({'scenario':scenario,'ready':True,'concurrent_CLI_write_read':True})
                finally:
                    if process.poll() is None:process.terminate()
                    process.wait(timeout=10)
print(json.dumps({'passed':True,'scenarios':results,'scope':'Packaged startup and CLI access with isolated profiles'},indent=2))
