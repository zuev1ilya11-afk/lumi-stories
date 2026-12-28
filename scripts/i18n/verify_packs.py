"""Check source revision and exact translation display keys before enabling a pack."""
import hashlib,json,pathlib,sys
ROOT=pathlib.Path(__file__).resolve().parents[2]
def keys(ep):
 out={'title'}
 def pres(p,x):
  if x and 'location' in x:out.add(p+'/location')
 for s in ep['scenes']:
  p='scene/'+s['id']
  for k in ('text','speaker'):
   if k in s:out.add(p+'/'+k)
  pres(p+'/presentation',s.get('presentation'))
  for i,b in enumerate(s.get('beats',[])):
   q=p+'/beat/'+str(i)
   for k in ('text','speaker'):
    if k in b:out.add(q+'/'+k)
   pres(q+'/presentation',b.get('presentation'))
  for c in s.get('choices',[]):out.add(p+'/choice/'+c['id'])
  if s.get('chat'):
   ch=s['chat']
   for k in ('status','context'):
    if k in ch:out.add(p+'/chat/'+k)
   for i,m in enumerate(ch['messages']):
    for k in ('text','meta'):
     if k in m:out.add(p+'/chat/'+str(i)+'/'+k)
 return out
sources={}
for path in ROOT.glob('src/content/**/episode-*.json'):
 if path.name.endswith('.assets.json'):continue
 src=json.loads(path.read_text())
 sources[src['id']]=(path,src)
groups=['approved']+(['preview'] if '--preview' in sys.argv else [])
total=0
for group in groups:
 for path in (ROOT/'src/i18n'/group).glob('*.json'):
  pack=json.loads(path.read_text());source,ep=sources[pack['episodeId']]
  assert pack['sourceSha256']==hashlib.sha256(source.read_bytes()).hexdigest(),f'{path}: stale source hash'
  assert pack['language'] in ('en','ko','de') and path.name==pack['episodeId']+'.'+pack['language']+'.json',f'{path}: identity mismatch'
  assert pack['status']==('reviewed' if group=='approved' else 'editorial-draft'),f'{path}: status mismatch'
  assert keys(ep)==set(pack['strings']),f'{path}: field coverage mismatch'
  assert all(isinstance(v,str) and v.strip() for v in pack['strings'].values()),f'{path}: empty/non-text field'
  print('PASS',group,path.name,len(pack['strings']))
  total+=1
print(total,'packs checked')
