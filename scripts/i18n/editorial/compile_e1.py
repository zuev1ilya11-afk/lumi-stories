"""Compile one edited E1 text pack, preserving every canonical display-field key."""
import json,re,hashlib,pathlib,sys
ROOT=pathlib.Path(__file__).resolve().parents[3]
SRC=ROOT/'src/content/last-online/season-1/episode-1.json'
src=json.loads(SRC.read_text())
# Native reader UI glossary and stable spelling choices.
dicts={
'en':{'Хансу · прибытие':'Hansu · Arrival','Восьмой этаж':'Eighth floor','Квартира Леры · ночь':"Lera’s apartment · Night",'Университет Хансу · утро':'Hansu University · Morning','Кафе кампуса':'Campus café','Последняя пара':'Last class','Лера':'Lera','Мина':'Mina','Кан Джунхо':'Kang Junho','SOA':'SOA','была в сети очень давно':'last seen a long time ago','прочитано':'read','Номер, который не должен отвечать':"The Number That Shouldn't Answer"},
'de':{'Хансу · прибытие':'Hansu · Ankunft','Восьмой этаж':'Achter Stock','Квартира Леры · ночь':'Leras Wohnung · Nacht','Университет Хансу · утро':'Universität Hansu · Morgen','Кафе кампуса':'Campus-Café','Последняя пара':'Letzte Vorlesung','Лера':'Lera','Мина':'Mina','Кан Джунхо':'Kang Junho','SOA':'SOA','была в сети очень давно':'vor langer Zeit online','прочитано':'gelesen','Номер, который не должен отвечать':'Die Nummer, die nicht antworten sollte'},
'ko':{'Хансу · прибытие':'한수 · 도착','Восьмой этаж':'8층','Квартира Леры · ночь':'레라의 집 · 밤','Университет Хансу · утро':'한수대학교 · 아침','Кафе кампуса':'교내 카페','Последняя пара':'마지막 수업','Лера':'레라','Мина':'미나','Кан Джунхо':'강준호','SOA':'SOA','была в сети очень давно':'오래전에 접속','прочитано':'읽음','Номер, который не должен отвечать':'응답할 리 없는 번호'}
}
def compile(lang):
 path=pathlib.Path(__file__).parent/f'last-online-s1-e1.{lang}.txt';glossary=dicts[lang]
 actual={};current=None
 for line in path.read_text().splitlines():
  if not line or line.startswith('#'):continue
  if line.startswith('[') and line.endswith(']'):
   current=line[1:-1]
   if current in actual:raise ValueError(f'duplicate {current}')
   actual[current]={'beats':[],'choices':[],'context':None,'summary':None}
  elif line.startswith('?'):actual[current]['choices'].append(line[1:])
  elif line.startswith('!'):actual[current]['context']=line[1:]
  elif line.startswith('~'):actual[current]['summary']=line[1:]
  else:actual[current]['beats'].append(line)
 strings={'title':glossary[src['title']]}
 assert set(actual)=={s['id'] for s in src['scenes']}
 for scene in src['scenes']:
  p='scene/'+scene['id'];draft=actual[scene['id']];beats=scene.get('beats',[])
  if len(beats)!=len(draft['beats']):raise ValueError(f'{scene["id"]} beats {len(beats)} vs {len(draft["beats"])}')
  if len(scene.get('choices',[]))!=len(draft['choices']):raise ValueError(f'{scene["id"]} choices mismatch')
  translated_by_source={}
  localized=[]
  for i,(b,t) in enumerate(zip(beats,draft['beats'])):
   assert t
   strings[p+f'/beat/{i}/text']=t
   translated_by_source[b['text']]=t
   speaker=glossary[b['speaker']] if 'speaker' in b else None
   if speaker:strings[p+f'/beat/{i}/speaker']=speaker
   localized.append((speaker+': ' if speaker else '')+t)
  # A few legacy message summaries contain narrative connective text; reviewed separately.
  strings[p+'/text']=draft['summary'] or '\n\n'.join(localized)
  if scene.get('speaker'):strings[p+'/speaker']=glossary[scene['speaker']]
  if scene.get('presentation',{}).get('location'):strings[p+'/presentation/location']=glossary[scene['presentation']['location']]
  for c,t in zip(scene.get('choices',[]),draft['choices']):strings[p+'/choice/'+c['id']]=t
  if scene.get('chat'):
   ch=scene['chat']
   if 'context' in ch:
    assert draft['context'],p
    strings[p+'/chat/context']=draft['context']
   if 'status' in ch:strings[p+'/chat/status']=glossary[ch['status']]
   for i,m in enumerate(ch['messages']):
    strings[p+f'/chat/{i}/text']=translated_by_source[m['text']]
    if 'meta' in m:strings[p+f'/chat/{i}/meta']=glossary[m['meta']]
  for b in beats:
   assert not b.get('presentation',{}).get('location')
 out={'episodeId':src['id'],'sourceSha256':hashlib.sha256(SRC.read_bytes()).hexdigest(),'status':'editorial-draft','language':lang,'strings':strings}
 dest=ROOT/'src/i18n/preview'/f'{src["id"]}.{lang}.json';dest.parent.mkdir(exist_ok=True,parents=True);dest.write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
 print(lang,len(strings),'fields',dest)
for lang in sys.argv[1:]:compile(lang)
