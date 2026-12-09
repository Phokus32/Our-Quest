"""Create a standalone local-data release. Never copy cloud configuration."""
from pathlib import Path
import re,shutil,sys
out=Path(sys.argv[1])
out.mkdir(parents=True,exist_ok=True)
for pattern in ('v*.js','v*.css','sw.js','icon-publisher.html','task-templates.json','manifest.webmanifest'):
 for f in Path('.').glob(pattern): shutil.copy(f,out/f.name)
shutil.copytree('assets',out/'assets',dirs_exist_ok=True)
s=Path('index.html').read_text()
s=re.sub(r'<script src="https://cdn.jsdelivr.net/npm/@supabase/.*?</script>','',s)
s=s.replace('<script src="config.js"></script>','<script>window.VALE_DEMO=true</script>').replace('\noqBoot();','\n// Local playtest')
s=s.replace('ourquest-stage1-data-v1','vale-sandbox-5').replace('coinRate:10','coinRate:8')
s=re.sub(r"for\(const \[owner,start,target,reward\] of \[\[.*?\]\]\)", "for(const [owner,start,target,reward] of [['beth',180,160,'New hiking boots'],['matthew',210,190,'Weekend away']])",s)
assert 'src="config.js"' not in s and 'oqBoot();' not in s and 'supabase.co/' not in s
(out/'index.html').write_text(s)
