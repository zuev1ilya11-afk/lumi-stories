"""Deterministic E2-only continuation projection. E1 remains read-only."""
import hashlib,json
from pathlib import Path
root=Path(__file__).resolve().parents[4]
src=root/'src/content/house-of-black-roses/season-2/episode-2.json'
e1=root/'src/content/house-of-black-roses/season-2/episode-1.json'
raw=json.loads(src.read_bytes())
def scene(s):
 out={k:s[k] for k in ('id','kind','choices','transitions','nextSceneId') if k in s}
 if 'choices' in out:out['choices']=[{k:v for k,v in c.items() if k!='text'} for c in out['choices']]
 return out
out={'sourceSha256':hashlib.sha256(src.read_bytes()).hexdigest(),'premiereSha256':hashlib.sha256(e1.read_bytes()).hexdigest(),'episode':{'id':raw['id'],'startSceneId':raw['startSceneId'],'scenes':[scene(s) for s in raw['scenes']]}}
(root/'supabase/functions/_shared/rosesSeason2E2/contract.json').write_text(json.dumps(out,ensure_ascii=False,separators=(',',':'))+'\n')
print(out['sourceSha256'],out['premiereSha256'])
