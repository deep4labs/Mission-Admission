from pathlib import Path
from base64 import b64encode
def read(path):return Path(path).read_text()
parts=['packages/school-knowledge/demo.mjs','packages/crm-adapter/pilot.mjs','apps/api/flow.mjs']
js='\n'.join('\n'.join(line for line in read(p).splitlines() if not line.startswith('import ')).replace('export ','').split('async function relay')[0] for p in parts)
app=read('apps/web/app.js')
app=app[:app.index('async function api')]+"""
let db=JSON.parse(localStorage.agyanData||'null')||initial()
apply(db,'retention',{})
localStorage.agyanData=JSON.stringify(db)
$('aiLabel').hidden=true
$('token').hidden=true
$('login').querySelector('button').textContent='Open simulated staff desk'
async function api(op,b){
 if(op==='options')return {families,grades,stages,sessions,slots:slots(db,Date.now())}
 if(op==='chat')return counsel(b.history,b.language)
 if(op==='report')return report(db)
 const result=op==='simulate'?apply(db,'due',{},Date.now()+25*3600000):apply(db,op==='assign'?'handoff':op,{...b,session_id:['advance','assign'].includes(op)?null:sid})
 localStorage.agyanData=JSON.stringify(db)
 return result
}
"""+app[app.index('function task'):]
avatar='data:image/png;base64,'+b64encode(Path('apps/web/aarohi.png').read_bytes()).decode()
html=read('apps/web/index.html').replace('<link rel="stylesheet" href="/style.css">','<style>'+read('apps/web/style.css').replace('/aarohi.png',avatar)+'</style>').replace('<script type="module" src="/app.js"></script>','<script type="module">'+js+'\n'+app+'</script>').replace('FICTIONAL DATA ONLY','OFFLINE SIMULATION · FICTIONAL DATA ONLY')
Path('/mnt/data/Mission-School-Demo.html').write_text(html)
