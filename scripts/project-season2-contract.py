"""Generate executable scene/choice-only graph from approved source; no dialogue or art."""
import json
from pathlib import Path
src=Path('src/content/last-online')
out=Path('supabase/functions/_shared/season2/contract.json')
def project(path):
    episode=json.loads(path.read_text())
    scene_keys=('id','kind','choices','transitions','nextSceneId')
    result={'id':episode['id'],'startSceneId':episode['startSceneId'],'scenes':[]}
    for scene in episode['scenes']:
        item={k:scene[k] for k in scene_keys if k in scene}
        if 'choices' in item:item['choices']=[{k:v for k,v in c.items() if k!='text'} for c in item['choices']]
        result['scenes'].append(item)
    return result
out.write_text(json.dumps({'season1':[project(src/f'season-1/episode-{i}.json') for i in range(1,6)],'premiere':project(src/'season-2/episode-1.json')},ensure_ascii=False,separators=(',',':'))+'\n')
