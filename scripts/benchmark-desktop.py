#!/usr/bin/env python3
"""Measure packaged executable first React effect, with no Node/dev server.
Uses an isolated profile; does not automate the UI or assert usability.
"""
import pathlib,subprocess,tempfile,os,time,json,statistics
app=pathlib.Path('/Applications/Digidex.app/Contents/MacOS/digidex-desktop')
with tempfile.TemporaryDirectory(prefix='digidex-startup-') as temp:
 root=pathlib.Path(temp);measurements=[];memory=[]
 for i in range(6):
  receipt=root/f'ready-{i}.json';env=os.environ.copy();env['DIGIDEX_PROFILE']=str(root/'profile');env['DIGIDEX_STARTUP_RECEIPT']=str(receipt);env['PATH']='/usr/bin:/bin:/usr/sbin:/sbin'
  start=time.perf_counter();process=subprocess.Popen([str(app)],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.PIPE)
  try:
   while not receipt.exists() and time.perf_counter()-start<30 and process.poll() is None:time.sleep(.01)
   if not receipt.exists():raise RuntimeError('Frontend readiness not observed; '+str(process.poll()))
   elapsed=(time.perf_counter()-start)*1000;measurements.append({'launch_to_ready_ms':elapsed,**json.loads(receipt.read_text())})
   time.sleep(2)
   value=subprocess.check_output(['ps','-p',str(process.pid),'-o','rss=,pcpu='],text=True).strip();memory.append(value)
  finally:process.terminate();process.wait(timeout=10)
 print(json.dumps({'launches':measurements,'first_launch_ms':measurements[0]['launch_to_ready_ms'],'warm_median_ms':statistics.median(x['launch_to_ready_ms'] for x in measurements[1:]),'rss_kib_and_cpu_percent_samples':memory,'scope':'Process launch to first React effect; main process RSS excludes WebKit helper processes; CPU sample is not a steady-state idle benchmark.'},indent=2))
