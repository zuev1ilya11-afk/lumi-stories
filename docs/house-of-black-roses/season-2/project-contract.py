import json
from pathlib import Path
root=Path(__file__).resolve().parents[3];src=root/'src/content/house-of-black-roses';out=root/'supabase/functions/_shared/rosesSeason2/contract.json'
def project(path):
 ep=json.loads(path.read_text());sc=[]
 for s in ep['scenes']:
  item={k:s[k] for k in ('id','kind','choices','transitions','nextSceneId') if k in s}
  if 'choices' in item:item['choices']=[{k:v for k,v in c.items() if k!='text'} for c in item['choices']]
  sc.append(item)
 return {'id':ep['id'],'startSceneId':ep['startSceneId'],'scenes':sc}
out.write_text(json.dumps({'season1':[project(src/f'season-1/episode-{i}.json') for i in range(1,6)],'premiere':project(src/'season-2/episode-1.json')},ensure_ascii=False,separators=(',',':'))+'\n')
