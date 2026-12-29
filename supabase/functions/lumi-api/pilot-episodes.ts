// Only actually published pilot continuations are allowed; access after E1 is paid.
import type {Progress,SaveProgressInput} from '../_shared/repository.ts';
const PILOTS = {
  "memory-for-two": {
    "episodeId": "memory-for-two-s1-e2",
    "previous": "memory-for-two-s1-e1",
    "previousTerminal": "mem_ep1_end",
    "start": "mem_ep2_01",
    "scenes": [
      "mem_ep2_01_emotion",
      "mem_ep2_01_metadata",
      "mem_ep2_01_quarantine",
      "mem_ep2_01",
      "mem_ep2_01_after",
      "mem_ep2_02",
      "mem_ep2_03",
      "mem_ep2_04",
      "mem_ep2_05",
      "mem_ep2_06",
      "mem_ep2_07",
      "mem_ep2_08",
      "mem_ep2_09",
      "mem_ep2_10_listen",
      "mem_ep2_10_evidence",
      "mem_ep2_10_distance",
      "mem_ep2_10",
      "mem_ep2_10_after",
      "mem_ep2_11",
      "mem_ep2_12",
      "mem_ep2_13",
      "mem_ep2_14",
      "mem_ep2_15",
      "mem_ep2_16_shared",
      "mem_ep2_16_copy",
      "mem_ep2_16_question",
      "mem_ep2_16",
      "mem_ep2_17",
      "mem_ep2_18",
      "mem_ep2_19",
      "mem_ep2_20",
      "mem_ep2_21",
      "mem_ep2_22",
      "mem_ep2_23",
      "mem_ep2_24",
      "mem_ep2_25",
      "mem_ep2_26",
      "mem_ep2_27",
      "mem_ep2_28",
      "mem_ep2_29"
    ]
  },
  "midnight-pulse": {
    "episodeId": "midnight-pulse-s1-e2",
    "previous": "midnight-pulse-s1-e1",
    "previousTerminal": "reveal_end",
    "start": "e2_roof",
    "scenes": [
      "e2_roof",
      "e2_city",
      "e2_receipt",
      "e2_receipt_part1_branch0",
      "e2_receipt_part1_branch1",
      "e2_receipt_part1_branch2",
      "e2_receipt_part2",
      "e2_receipt_part3_branch0",
      "e2_receipt_part3_branch1",
      "e2_receipt_part3_branch2",
      "e2_receipt_part4",
      "e2_map_choice",
      "e2_recordshop",
      "e2_recordshop_part1_branch0",
      "e2_recordshop_part1_branch1",
      "e2_recordshop_part2",
      "e2_tram",
      "e2_tram_part1_branch0",
      "e2_tram_part1_branch1",
      "e2_tram_part2",
      "e2_studio",
      "e2_studio_part1_branch0",
      "e2_studio_part2",
      "e2_station",
      "e2_platform",
      "e2_platform_part1_branch0",
      "e2_platform_part1_branch1",
      "e2_platform_part1_branch2",
      "e2_platform_part2_branch0",
      "e2_platform_part2_branch1",
      "e2_platform_part3",
      "e2_ballroom",
      "e2_ballroom_part1_branch0",
      "e2_ballroom_part1_branch1",
      "e2_ballroom_part1_branch2",
      "e2_ballroom_part2",
      "e2_nika_balcony",
      "e2_dance_choice",
      "e2_dance_noel",
      "e2_dance_mara",
      "e2_dance_pixie",
      "e2_dance_pixie_part1_branch0",
      "e2_dance_pixie_part1_branch1",
      "e2_dance_pixie_part2",
      "e2_inner",
      "e2_labels",
      "e2_labels_part1_branch0",
      "e2_labels_part1_branch1",
      "e2_labels_part1_branch2",
      "e2_labels_part2",
      "e2_label_choice",
      "e2_copy",
      "e2_cut",
      "e2_ledger",
      "e2_pull",
      "e2_staff",
      "e2_truth_choice",
      "e2_noel_truth",
      "e2_noel_action",
      "e2_corridor",
      "e2_corridor_part1_branch0",
      "e2_corridor_part1_branch1",
      "e2_corridor_part2",
      "e2_archive",
      "e2_mirror_clock",
      "e2_end"
    ]
  }
} as const;
export function isPilotStory(storyId:string):storyId is keyof typeof PILOTS {
  return Object.prototype.hasOwnProperty.call(PILOTS,storyId);
}
function equalInherited(previous:Progress,input:SaveProgressInput):boolean {
  const clean=(flags:Record<string,unknown>)=>Object.entries(flags).filter(([,v])=>typeof v==='string'||typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v)).sort(([a],[b])=>a.localeCompare(b));
  return previous.junhoScore===input.junhoScore && previous.taeyunScore===input.taeyunScore &&
    previous.truthScore===input.truthScore && previous.riskScore===input.riskScore &&
    Object.keys(input.flags).length===clean(input.flags).length &&
    JSON.stringify(clean(previous.flags))===JSON.stringify(clean(input.flags));
}
export function pilotEpisodeGuard(input:SaveProgressInput,previous:Progress|null):{allowed:boolean;error?:'INVALID_PILOT_EPISODE'|'INVALID_PILOT_SCENE'|'PILOT_CONTINUATION_REQUIRED';status?:400|409} {
  if(!isPilotStory(input.storyId)) return {allowed:false};
  const contract=PILOTS[input.storyId];
  if(input.seasonId!=='season-1'||(input.episodeId!==contract.previous&&input.episodeId!==contract.episodeId)) return {allowed:false,error:'INVALID_PILOT_EPISODE',status:400};
  // Keep the original free first episode and its existing signed workflow.
  if(input.episodeId===contract.previous) return {allowed:true};
  if(!(contract.scenes as readonly string[]).includes(input.sceneId)) return {allowed:false,error:'INVALID_PILOT_SCENE',status:400};
  if(previous?.episodeId===contract.episodeId) return {allowed:true}; // existing same-episode signed progress contract
  if(!previous||previous.storyId!==input.storyId||previous.seasonId!==input.seasonId||
    previous.episodeId!==contract.previous||previous.sceneId!==contract.previousTerminal||
    input.sceneId!==contract.start||!equalInherited(previous,input)) return {allowed:false,error:'PILOT_CONTINUATION_REQUIRED',status:409};
  return {allowed:true};
}
export function pilotPublishedSceneIds(storyId:keyof typeof PILOTS):readonly string[]{return PILOTS[storyId].scenes;}

export function pilotPurchaseEligible(storyId:string,progress:Progress|null):boolean{
 if(!isPilotStory(storyId)||!progress||progress.storyId!==storyId||progress.seasonId!=='season-1')return false;
 const contract=PILOTS[storyId];
 return (progress.episodeId===contract.previous&&progress.sceneId===contract.previousTerminal)||
   (progress.episodeId===contract.episodeId&&(contract.scenes as readonly string[]).includes(progress.sceneId));
}
