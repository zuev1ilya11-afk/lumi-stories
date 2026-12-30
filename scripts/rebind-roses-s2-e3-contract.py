"""Rebind approved presentation/editorial-only changes to exact source SHA. Refuse graph drift."""
import hashlib,json
from pathlib import Path
src=Path('src/content/house-of-black-roses/season-2/episode-3.json')
target=Path('supabase/functions/_shared/rosesSeason2E3/contract.json')
source=json.loads(src.read_bytes()); current=json.loads(target.read_bytes())
def compact(value):return json.dumps(value,ensure_ascii=False,separators=(',',':'))
def digest(value):return hashlib.sha256(compact(value).encode()).hexdigest()
projection={'id':source['id'],'startSceneId':source['startSceneId'],'scenes':[{k:([{ck:cv for ck,cv in c.items() if ck!='text'} for c in s[k]] if k=='choices' else s[k]) for k in ('id','kind','choices','transitions','nextSceneId') if k in s} for s in source['scenes']]}
e1=json.loads(Path('supabase/functions/_shared/rosesSeason2/contract.json').read_bytes())['premiere']
e2=json.loads(Path('supabase/functions/_shared/rosesSeason2E2/contract.json').read_bytes())['episode']
assert projection==current['episode'],'E3 semantic graph changed'
assert digest([e1,e2])==current['previousGraphSha'],'E2 graph changed'
assert digest([e1,e2,projection])==current['graphSha'],'E3 digest mismatch'
current['sourceSha256']=hashlib.sha256(src.read_bytes()).hexdigest()
target.write_text(compact(current)+'\n')
print('exact semantic chain unchanged; source SHA',current['sourceSha256'])
