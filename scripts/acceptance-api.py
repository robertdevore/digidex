#!/usr/bin/env python3
"""Test the native installed API without printing credential material."""
import http.client, json, pathlib, socket, subprocess, sys, tempfile, time
cli=str(pathlib.Path(sys.argv[1] if len(sys.argv)>1 else 'target/release/digidex').resolve())
with tempfile.TemporaryDirectory(prefix='digidex-api-acceptance-') as temp:
 base=[cli,'--profile',temp]
 def token(label,role):
  r=json.loads(subprocess.check_output(base+['api','token','--label',label,'--role',role],text=True))
  return r['data']['token']
 observer=token('reader','observer');researcher=token('researcher','researcher');administrator=token('settings-admin','administrator')
 with socket.socket() as probe:probe.bind(('127.0.0.1',0));port=probe.getsockname()[1]
 server=subprocess.Popen(base+['api','serve','--port',str(port)],stdout=subprocess.DEVNULL,stderr=subprocess.PIPE)
 def request(action,args,credential=None,origin=None,dry_run=False):
  headers={'Content-Type':'application/json'}
  if credential:headers['Authorization']='Bearer '+credential
  if origin:headers['Origin']=origin
  c=http.client.HTTPConnection('127.0.0.1',port,timeout=5)
  c.request('POST','/v1/command',json.dumps({'action':action,'args':args,'dry_run':dry_run}),headers)
  r=c.getresponse();status=r.status;data=json.loads(r.read());c.close();return status,data
 try:
  for _ in range(100):
   try:
    with socket.create_connection(('127.0.0.1',port),timeout=.1):break
   except OSError:time.sleep(.05)
  mutation={'record':{'kind':'person','name':'API acceptance fixture'}}
  assert request('mutate',mutation)[0]==403
  assert request('mutate',mutation,'invalid')[0]==403
  assert request('list',{},observer)[0]==200
  assert request('mutate',mutation,observer)[0]==403
  assert request('propose',mutation,researcher)[0]==200
  assert request('list',{},observer,'https://example.com')[0]==403
  assert request('settings_set',{'key':'theme','value':'dark','expected_value':None},observer)[0]==403
  assert request('settings_set',{'key':'theme','value':'dark','expected_value':None},administrator)[0]==200
  assert request('settings_set',{'key':'theme','value':'light','expected_value':None},administrator)[0]==409
  assert request('settings_set',{'key':'theme','value':'light','expected_value':'dark'},administrator,dry_run=True)[0]==200
  assert request('settings_get',{'key':'theme'},administrator)[1]['data']=='dark'
  replacement=token('reader','observer')
  assert request('list',{},observer)[0]==403
  assert request('list',{},replacement)[0]==200
  print(json.dumps({'passed':True,'checks':['missing credential rejected','invalid credential rejected','observer read allowed','observer mutation rejected','research proposal accepted','browser origin rejected','rotated credential revoked','replacement credential accepted','conditional settings authorization','stale settings write returns 409','conditional dry-run leaves setting unchanged']},indent=2))
 finally:
  server.terminate();server.wait(timeout=10)
