import {expect,it} from 'vitest';
import {episodes} from './episodes';
import {getScenePresentation, getEvidenceCue} from '../features/story/presentation';
it('reveals only the verified clue that belongs to the current beat, with source distinction',()=>{
 const s=episodes[1].scenes.find(s=>s.id==='ep2_last_call')!;
 expect(getEvidenceCue(s,s.beats![0])).toBeUndefined();expect(getEvidenceCue(s,s.beats![3])).toEqual({time:'02:17',label:'Звонок · со слов Тэюна'});
 const a=episodes[2].scenes.find(x=>x.id==='ep3_viewing')!;expect(getEvidenceCue(a,a.beats![1])).toBeUndefined();expect(getEvidenceCue(a,a.beats![3])).toEqual({time:'02:19',label:'Восстановленная запись'});
});
it('provides three unique authored ending illustrations and an evidence cutaway in Episode 5 without revealing other endings',()=>{
 const e=episodes[4];const finals=e.scenes.filter(s=>s.kind==='terminal');expect(finals).toHaveLength(3);
 const arts=finals.map(s=>getScenePresentation(s,s.beats!.at(-1)).cg);expect(arts.every(a=>a?.startsWith('assets/last-online/ep5/cg/ending-'))).toBe(true);expect(new Set(arts).size).toBe(3);
 const handover=e.scenes.find(s=>s.id==='ep5_device_handover')!;expect(getScenePresentation(handover,handover.beats![0]).cg).toContain('evidence-phone');expect(getScenePresentation(handover,handover.beats![1]).cg).toContain('e5-legal-wide');expect(getScenePresentation(handover,handover.beats![1]).cg).not.toContain('evidence-phone');
});
it('gives visibly different art to the three crowd decisions, not the same pose for every choice',()=>{const e=episodes[2];const ids=['ep3_public_leave','ep3_public_taeyun','ep3_public_speak'];const images=ids.map(id=>getScenePresentation(e.scenes.find(s=>s.id===id)!).cg);expect(images.every(Boolean)).toBe(true);expect(new Set(images).size).toBe(3);});
it('shows a document cutaway at the actual proof and suppression discussion before returning to the characters',()=>{const e=episodes[3];for(const id of ['ep4_records_proof','ep4_records_suppression']){const s=e.scenes.find(x=>x.id===id)!;expect(getScenePresentation(s,s.beats![0]).cg).toContain('records-evidence');expect(getScenePresentation(s,s.beats!.at(-1)).cg).not.toContain('records-evidence');}});
