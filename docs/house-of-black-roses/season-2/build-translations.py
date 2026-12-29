import json, re, hashlib
from pathlib import Path
root=Path(__file__).resolve().parents[3]; src=root/'src/content/house-of-black-roses/season-2/episode-1.json'; episode=json.loads(src.read_text()); sha=hashlib.sha256(src.read_bytes()).hexdigest()
locales={
 'en':({'Эвелин':'Evelyn','Адриан':'Adrian','Люциан':'Lucian','Изабель':'Isabelle'},{'Три недели спустя':'Three weeks later','Городская квартира · утро':'City apartment · morning','Вагон · поздний вечер':'Train carriage · late evening','Вагон · вечер':'Train carriage · evening','Городская квартира · после дождя':'City apartment · after the rain','Галерея Рейвенхолла · утро':'Ravenhall gallery · morning','Галерея Рейвенхолла':'Ravenhall gallery','Город · утро':'City · morning','Городской архив · день':'City archive · daytime','Городской архив · вечер':'City archive · evening','Оранжерея музея · вечер':'Museum conservatory · evening','Вход в музей · вечер':'Museum entrance · evening','Читальный зал · 22:16':'Reading room · 22:16','Выход из музея · ночь':'Museum exit · night','Кафе · ночь':'Café · night','Ворота Рейвенхолла · ночь':'Ravenhall gates · night','Город · ночь':'City · night'},'A Letter from the Ashes')
}
keys=['Три недели спустя','Городская квартира · утро','Вагон · поздний вечер','Вагон · вечер','Городская квартира · после дождя','Галерея Рейвенхолла · утро','Галерея Рейвенхолла','Город · утро','Городской архив · день','Городской архив · вечер','Оранжерея музея · вечер','Вход в музей · вечер','Читальный зал · 22:16','Выход из музея · ночь','Кафе · ночь','Ворота Рейвенхолла · ночь','Город · ночь']
locales['de']=({'Эвелин':'Evelyn','Адриан':'Adrian','Люциан':'Lucian','Изабель':'Isabelle'},dict(zip(keys,['Drei Wochen später','Stadtwohnung · Morgen','Zugabteil · später Abend','Zugabteil · Abend','Stadtwohnung · nach dem Regen','Ravenhall-Galerie · Morgen','Ravenhall-Galerie','Stadt · Morgen','Stadtarchiv · Tag','Stadtarchiv · Abend','Wintergarten des Museums · Abend','Museumseingang · Abend','Lesesaal · 22:16','Museumsausgang · Nacht','Café · Nacht','Tor von Ravenhall · Nacht','Stadt · Nacht'])),'Ein Brief aus der Asche')
locales['ko']=({'Эвелин':'에블린','Адриан':'에이드리언','Люциан':'루시안','Изабель':'이자벨'},dict(zip(keys,['3주 후','도시의 아파트 · 아침','기차 객실 · 늦은 저녁','기차 객실 · 저녁','도시의 아파트 · 비가 그친 뒤','레이븐홀 갤러리 · 아침','레이븐홀 갤러리','도시 · 아침','도시 기록 보관소 · 낮','도시 기록 보관소 · 저녁','박물관 온실 · 저녁','박물관 입구 · 저녁','열람실 · 22:16','박물관 출구 · 밤','카페 · 밤','레이븐홀 정문 · 밤','도시 · 밤'])),'잿더미에서 온 편지')

for lang,(names,locations,title) in locales.items():
 text=(Path(__file__).parent/f'episode-1.{lang}.txt').read_text(); sections={}
 for m in re.finditer(r'^\[([^\]]+)\]\n(.*?)(?=^\[|\Z)',text,re.M|re.S):sections['br2e1_'+m.group(1)]=[l for l in m.group(2).splitlines() if l.strip()]
 strings={'title':title};assert set(sections)==set(s['id'] for s in episode['scenes'])
 for scene in episode['scenes']:
  prefix='scene/'+scene['id']; lines=sections[scene['id']]; b=[l for l in lines if not l.startswith('?')]; c=[l[1:] for l in lines if l.startswith('?')];assert len(b)==len(scene['beats']) and len(c)==len(scene.get('choices',[])),scene['id']
  strings[prefix+'/presentation/location']=locations[scene['presentation']['location']]; joined=[]
  for i,(beat,translated) in enumerate(zip(scene['beats'],b)):
   assert translated.strip(); strings[f'{prefix}/beat/{i}/text']=translated
   if 'speaker' in beat: name=names[beat['speaker']];strings[f'{prefix}/beat/{i}/speaker']=name;joined.append(name+': '+translated)
   else:joined.append(translated)
  strings[prefix+'/text']='\n\n'.join(joined)
  for choice,translated in zip(scene.get('choices',[]),c):strings[prefix+'/choice/'+choice['id']]=translated
 out=root/'src/i18n/preview'/f"{episode['id']}.{lang}.json";out.parent.mkdir(exist_ok=True,parents=True);out.write_text(json.dumps({'episodeId':episode['id'],'sourceSha256':sha,'status':'editorial-draft','language':lang,'strings':strings},ensure_ascii=False,indent=2)+'\n');print(lang,len(strings),'fields',sha)
