#!/usr/bin/env python3
"""Isolated black-box regressions for import, graph and complete CLI exports."""
import json,pathlib,subprocess,tempfile,sys
cli=str(pathlib.Path(sys.argv[1] if len(sys.argv)>1 else 'target/release/digidex').resolve())
results={}
with tempfile.TemporaryDirectory(prefix='digidex-hardening-before-') as tmp:
 root=pathlib.Path(tmp)
 def run(profile,action,args):
  p=root/'request.json';p.write_text(json.dumps({'action':action,'args':args}))
  r=subprocess.run([cli,'--profile',str(root/profile),'command','--input',str(p)],capture_output=True,text=True)
  return r.returncode,json.loads(r.stdout or r.stderr)
 def rec(id,kind='person',fields={}):return {'id':id,'kind':kind,'name':id,'revision':1,'fields':fields}
 results['wrong_reference_type_accepted']=run('wrong','import',{'records':[rec('person'),rec('product','product',{'organization_id':'person'})]})[0]==0
 results['invalid_edge_direction_accepted']=run('edge','import',{'records':[rec('a'),rec('b')],'edges':[{'id':'edge','source':'a','target':'b','relationship':'test','direction':'sideways','revision':1}]})[0]==0
 run('graph','import',{'records':[rec('root'),rec('target'),rec('extra')],'edges':[{'id':id,'source':'root','target':target,'relationship':'test','revision':1} for id,target in [('a','target'),('b','extra')]]})
 _,g=run('graph','graph',{'id':'root','target':'target'});g=g['data'];ids={n['id'] for n in g['nodes']};results['path_has_dangling_edges']=any(e['source'] not in ids or e['target'] not in ids for e in g['edges'])
 run('bounded','import',{'records':[rec('a'),rec('b')],'edges':[{'id':f'edge-{i:04}','source':'a','target':'b','relationship':'test','revision':1} for i in range(1001)]})
 _,bounded=run('bounded','graph',{'id':'a','depth':1});bounded=bounded['data']
 results['edge_limit_reported']=bounded['truncated'] and len(bounded['edges'])==1000 and len(bounded['nodes'])==2
 graph_out=root/'graph.json'
 subprocess.run([cli,'--profile',str(root/'bounded'),'export','--format','graph','--out',str(graph_out)],capture_output=True,check=True)
 results['graph_exported_of_1001']=len(json.loads(graph_out.read_text()))
 run('markdown','import',{'records':[rec(f'row-{i:04}') for i in range(1001)]})
 out=root/'out.md';subprocess.run([cli,'--profile',str(root/'markdown'),'export','--format','markdown','--out',str(out)],capture_output=True,check=True)
 results['markdown_exported_of_1001']=out.read_text().count('\nID: ')
 results['export_mode']=oct(out.stat().st_mode & 0o777)
 # Global option values must never influence entity alias dispatch.
 p=root/'person.json';p.write_text('{"name":"Alias fixture"}')
 r=subprocess.run([cli,'--profile','products','people','create','--input',str(p)],cwd=root,capture_output=True,text=True,check=True)
 results['profile_alias_kind']=json.loads(r.stdout)['data']['kind']
 assert results['wrong_reference_type_accepted'] is False, results
 assert results['invalid_edge_direction_accepted'] is False, results
 assert results['path_has_dangling_edges'] is False, results
 assert results['markdown_exported_of_1001']==1001, results
 assert results['profile_alias_kind']=='person', results
 assert results['export_mode']=='0o600', results
 assert results['edge_limit_reported'], results
 assert results['graph_exported_of_1001']==1001, results
 for invalid in [[], "text", 42, True]:
  p.write_text(json.dumps(invalid))
  result=subprocess.run([cli,'--profile',str(root/'invalid'),'people','create','--input',str(p)],capture_output=True,text=True)
  assert result.returncode==1, result
  assert json.loads(result.stderr)['error']['code']=='validation', result
 results['malformed_entity_inputs_rejected']=4
 results['passed']=True
print(json.dumps(results,indent=2))
