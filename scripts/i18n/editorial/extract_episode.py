"""Print canonical episode text in the editorial compiler's format, for translation."""
import json,pathlib,sys
ep=json.loads(pathlib.Path(sys.argv[1]).read_text())
print('#',ep['title'],ep['id'])
for s in ep['scenes']:
 print('\n['+s['id']+']')
 beats=s.get('beats',[])
 if s['kind']=='message' or not beats:print('~'+s['text'].replace('\n',' '))
 for b in beats:print(b['text'].replace('\n',' '))
 for c in s.get('choices',[]):print('?'+c['text'])
 if s.get('chat'):
  ch=s['chat']
  if 'context' in ch:print('!'+ch['context'])
  for i,m in enumerate(ch['messages']):
   if not any(m['text']==b['text'] for b in beats):print('@'+str(i)+':'+m['text'])
