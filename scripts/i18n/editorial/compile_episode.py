"""Compile one episode from authored per-beat text, preserving exact display keys.
Each [scene-id] section: one line per beat, ?choice, !chat context,
~legacy/full scene summary (required if message scene source differs),
@i:chat text override if its source doesn't match a beat, %i:chat meta override.
metadata.tsv: original text, English, Korean, German separated by tabs.
"""
import json,pathlib,sys,hashlib
ROOT=pathlib.Path(__file__).resolve().parents[3]
DIR=pathlib.Path(__file__).parent
def metadata(lang):
 idx={'en':1,'ko':2,'de':3}[lang]
 result={}
 for file in [ROOT/'src/i18n/interface.tsv',DIR/'metadata.tsv']:
  if not file.exists():continue
  for line in file.read_text().splitlines():
   cols=line.split('\t')
   if len(cols)==4:result[cols[0]]=cols[idx]
 return result
def load_text(path):
 scenes={};active=None
 for line in path.read_text().splitlines():
  if not line or line.startswith('#'):continue
  if line.startswith('[') and line.endswith(']'):
   active=line[1:-1]
   if active in scenes:raise ValueError('duplicate scene '+active)
   scenes[active]={'beats':[],'choices':[],'chat':{},'meta':{}}
  elif active is None:raise ValueError('text before scene')
  elif line[0]=='?':scenes[active]['choices'].append(line[1:])
  elif line[0]=='!':scenes[active]['context']=line[1:]
  elif line[0]=='~':scenes[active]['summary']=line[1:]
  elif line[0] in '@%':
   i,value=line[1:].split(':',1);scenes[active]['chat' if line[0]=='@' else 'meta'][int(i)]=value
  else:scenes[active]['beats'].append(line)
 return scenes
def compile(source,lang):
 ep=json.loads(source.read_text());id=ep['id'];draft=load_text(DIR/f'{id}.{lang}.txt');gloss=metadata(lang)
 def known(s):
  if s in gloss:return gloss[s]
  if not any('\u0400'<=c<='\u04ff' for c in s):return s
  raise ValueError(f'No reviewed metadata translation: {s}')
 out={'title':known(ep['title'])}
 def pres(p,x):
  if x and 'location' in x:out[p+'/location']=known(x['location'])
 assert set(draft)=={s['id'] for s in ep['scenes']},(set(draft)^{s['id'] for s in ep['scenes']})
 for s in ep['scenes']:
  p='scene/'+s['id'];t=draft[s['id']];beats=s.get('beats',[])
  if len(beats)!=len(t['beats']):raise ValueError(f'{s["id"]} beats {len(beats)} vs {len(t["beats"])}')
  if len(s.get('choices',[]))!=len(t['choices']):raise ValueError(f'{s["id"]} choices mismatch')
  translated_by_source={};joined=[]
  for i,(b,btext) in enumerate(zip(beats,t['beats'])):
   assert btext.strip(),(p,i)
   q=p+'/beat/'+str(i);out[q+'/text']=btext;translated_by_source[b['text']]=btext
   speaker=known(b['speaker']) if 'speaker' in b else None
   if speaker is not None:out[q+'/speaker']=speaker
   pres(q+'/presentation',b.get('presentation'))
   joined.append((speaker+': ' if speaker else '')+btext)
  if not t.get('summary') and (s['kind']=='message' or not beats):raise ValueError(f'Explicit legacy summary required for {p}')
  out[p+'/text']=t.get('summary','\n\n'.join(joined))
  if 'speaker' in s:out[p+'/speaker']=known(s['speaker'])
  pres(p+'/presentation',s.get('presentation'))
  for c,v in zip(s.get('choices',[]),t['choices']):out[p+'/choice/'+c['id']]=v
  if s.get('chat'):
   ch=s['chat']
   if 'context' in ch:out[p+'/chat/context']=t['context']
   if 'status' in ch:out[p+'/chat/status']=known(ch['status'])
   for i,m in enumerate(ch['messages']):
    value=t['chat'].get(i,translated_by_source.get(m['text']))
    if value is None:raise ValueError(f'{p} chat {i} needs explicit translation')
    out[p+'/chat/'+str(i)+'/text']=value
    if 'meta' in m:out[p+'/chat/'+str(i)+'/meta']=t['meta'][i] if i in t['meta'] else known(m['meta'])
 pack={'episodeId':id,'sourceSha256':hashlib.sha256(source.read_bytes()).hexdigest(),'status':'editorial-draft','language':lang,'strings':out}
 if any(not isinstance(v,str) or not v.strip() for v in out.values()):raise ValueError('empty field')
 dest=ROOT/'src/i18n/preview'/f'{id}.{lang}.json';dest.parent.mkdir(exist_ok=True,parents=True);dest.write_text(json.dumps(pack,ensure_ascii=False,indent=2)+'\n');print('PASS',id,lang,len(out))
if __name__=='__main__':
 source=ROOT/sys.argv[1]
 for lang in sys.argv[2:]:compile(source,lang)
