#!/usr/bin/env python3
"""Black-box native CLI acceptance; isolated temporary profiles; no server/Node."""
import json, pathlib, subprocess, tempfile, time, statistics, sys
cli=str(pathlib.Path(sys.argv[1] if len(sys.argv)>1 else 'target/release/digidex').resolve())
with tempfile.TemporaryDirectory(prefix='digidex-cli-acceptance-') as temp:
 root=pathlib.Path(temp);profile=root/'profile'
 def call(*args,ok=True):
  result=subprocess.run([cli,'--profile',str(profile),*args],capture_output=True,text=True)
  assert (result.returncode==0)==ok,(args,result.stdout,result.stderr)
  return json.loads(result.stdout if ok else result.stderr)
 def file(name,data):
  p=root/name;p.write_text(json.dumps(data));return str(p)
 person=call('people','create','--input',file('person.json',{'name':'Acceptance Person'}))['data']
 org=call('organizations','create','--input',file('org.json',{'name':'Acceptance Organization'}))['data']
 product=call('products','create','--input',file('product.json',{'name':'Acceptance Product'}))['data']
 evidence=call('evidence','add','--input',file('evidence.json',{'name':'User-provided evidence','classification':'reported_claim','fields':{'claim':'Synthetic acceptance fixture','source_document':'acceptance-cli.py'}}))['data']
 call('relationships','create','--input',file('edge.json',{'source':person['id'],'target':product['id'],'relationship':'evaluates','verified':True,'evidence':[evidence['id']]}))
 path=call('graph','path',person['id'],product['id'],'--verified')['data'];assert path['path']==[person['id'],product['id']]
 proposal=call('proposals','create','--input',file('proposal.json',{'record':{'kind':'person','name':'Proposed Researcher','sources':[evidence['id']],'classification':'reported_claim'}}))['data']
 call('proposals','approve',proposal['id'],'--confirm')
 call('people','update',person['id'],'--patch',file('patch.json',{'notes':'Current revision'}),'--expected-revision','1')
 assert call('people','update',person['id'],'--patch',file('patch.json',{'notes':'Stale revision'}),'--expected-revision','1',ok=False)['error']['code']=='conflict'
 call('review','weekly')
 export=root/'export.json';call('export','--out',str(export));backup=call('backup','create')['data']['path'];call('backup','verify',backup)
 profile=root/'restored';call('backup','restore',backup,'--confirm');call('doctor');assert call('people','show',person['id'])['data']['notes']=='Current revision'
 profile=root/'json-restored';call('import',str(export));call('doctor');assert call('people','show',person['id'])['data']['revision']==2
 times=[]
 for _ in range(30):
  t=time.perf_counter();call('status');times.append((time.perf_counter()-t)*1000)
 print(json.dumps({'passed':True,'scenarios':['native CRUD','evidence graph','proposal approval','stale update rejection','weekly review','JSON and SQLite recovery','restart persistence'],'cli_status_median_ms':statistics.median(times),'cli_status_p95_ms':sorted(times)[28]},indent=2))
