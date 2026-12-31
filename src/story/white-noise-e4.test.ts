import {test,expect} from 'vitest';
import {existsSync,readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parseEpisode,type StoryState} from './schema';
import {validateEpisode,enumeratePaths} from './validator';
import {extractEpisodeStrings,applyEpisodeTranslation} from '../i18n/content';
import raw1 from '../content/white-noise/season-1/episode-1.json';
import raw2 from '../content/white-noise/season-1/episode-2.json';
import raw3 from '../content/white-noise/season-1/episode-3.json';
import raw4 from '../content/white-noise/season-1/episode-4.json';
import en from '../i18n/approved/white-noise-s1-e4.en.json';
import de from '../i18n/approved/white-noise-s1-e4.de.json';
import ko from '../i18n/approved/white-noise-s1-e4.ko.json';
const [e1,e2,e3,e4]=[raw1,raw2,raw3,raw4].map(parseEpisode);
test('E4 exact 125 CG and reviewed locale fields/hash',()=>{
expect(e4.scenes).toHaveLength(67);expect(e4.scenes.flatMap(x=>x.beats??[])).toHaveLength(125);
for(const s of e4.scenes)for(const b of s.beats??[])expect(b.presentation?.cg&&existsSync('public/'+b.presentation.cg),s.id).toBe(true);
const sha=createHash('sha256').update(readFileSync('src/content/white-noise/season-1/episode-4.json')).digest('hex');
const original=extractEpisodeStrings(e4);expect(Object.keys(original)).toHaveLength(343);
for(const pack of [en,de,ko]){expect(pack.status).toBe('reviewed');expect(pack.sourceSha256).toBe(sha);const tr=applyEpisodeTranslation(e4,pack);expect(extractEpisodeStrings(tr)).toEqual(pack.strings);expect(applyEpisodeTranslation(tr,{episodeId:e4.id,strings:original})).toEqual(e4);}
});
test('all E4 predecessor-relevant flag classes route to terminal and preserve original choice/evidence/budget conditions',()=>{
const zero:StoryState={junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0,flags:{}};
let states=[zero];const totals:number[]=[];
for(const e of [e1,e2,e3]){states=states.flatMap(st=>enumeratePaths(e,st).map(p=>{expect(p.terminal).toBe(true);return p.state;}));totals.push(states.length)}
expect(totals).toEqual([162,6804,30618]);
const keys=['wn_c5','wn_c6','wn_c8','wn_c9','wn_c10','wn_c11'];const classes=new Map<string,{state:StoryState,count:number}>();for(const st of states){const k=JSON.stringify(keys.map(x=>st.flags[x]??null)),old=classes.get(k);if(old)old.count++;else classes.set(k,{state:st,count:1});}
expect(classes.size).toBe(324);expect(validateEpisode(e4)).toEqual([]);const visited=new Set<string>();let routes=0,weighted=0;
for(const {state:st,count} of classes.values()){const result=enumeratePaths(e4,st);for(const p of result){expect(p.terminal).toBe(true);expect(p.sceneIds.at(-1)).toBe('wn4_end');for(const id of p.sceneIds)visited.add(id);for(const [k,v] of Object.entries(st.flags))expect(p.state.flags[k]).toBe(v);const f=p.state.flags;expect(p.sceneIds.includes('wn4_money_b')).toBe(f.wn_c12==='B');expect(p.sceneIds.includes('wn4_library_budget_b')).toBe(f.wn_c12==='B');expect(p.sceneIds.includes('wn4_cafe_money_b')).toBe(f.wn_c12==='B');for(const [suffix,flag] of [['a','A'],['b','B'],['c','C']])expect(p.sceneIds.includes('wn4_library_photo_'+suffix)).toBe(f.wn_c6===flag);expect(p.sceneIds.includes('wn4_friend_b')).toBe(f.wn_c14==='B');expect(p.sceneIds.includes('wn4_friend_c')).toBe(f.wn_c14==='C');}
routes+=result.length;weighted+=result.length*count;}
expect(visited.size).toBe(67);expect(routes).toBe(5832);expect(weighted).toBe(551124);
},120000);
