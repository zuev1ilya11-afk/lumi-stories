import {validMemoryE4} from '../_shared/memoryE4/contract.ts';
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
export type PilotContinuation={episodeId:string;previous:string;previousTerminal:string;start:string;scenes:readonly string[]};
// Empty until an actual weekly chapter passes release QA. Each continuation
// is generated from that exact published graph, not a prospective draft.
const LATER_PUBLISHED:Readonly<Partial<Record<keyof typeof PILOTS,readonly PilotContinuation[]>>>={
  "memory-for-two": [{
    "episodeId": "memory-for-two-s1-e3",
    "previous": "memory-for-two-s1-e2",
    "previousTerminal": "mem_ep2_29",
    "start": "mem_ep3_01",
    "scenes": [
      "mem_ep3_01_case1",
      "mem_ep3_01_case2",
      "mem_ep3_01_case3",
      "mem_ep3_01",
      "mem_ep3_01_after",
      "mem_ep3_02",
      "mem_ep3_03",
      "mem_ep3_04",
      "mem_ep3_05",
      "mem_ep3_06",
      "mem_ep3_07",
      "mem_ep3_08",
      "mem_ep3_09",
      "mem_ep3_10",
      "mem_ep3_11",
      "mem_ep3_12",
      "mem_ep3_13",
      "mem_ep3_14_case1",
      "mem_ep3_14_otherwise",
      "mem_ep3_14",
      "mem_ep3_14_after",
      "mem_ep3_15",
      "mem_ep3_16",
      "mem_ep3_17",
      "mem_ep3_18",
      "mem_ep3_19",
      "mem_ep3_20",
      "mem_ep3_21",
      "mem_ep3_22",
      "mem_ep3_23_case1",
      "mem_ep3_23_case2",
      "mem_ep3_23_case3",
      "mem_ep3_23",
      "mem_ep3_23_after",
      "mem_ep3_24",
      "mem_ep3_25",
      "mem_ep3_26",
      "mem_ep3_27",
      "mem_ep3_28",
      "mem_ep3_29"
    ]
  }],
  "midnight-pulse": [
    {
      "episodeId": "midnight-pulse-s1-e3",
      "previous": "midnight-pulse-s1-e2",
      "previousTerminal": "e2_end",
      "start": "e3_cashier",
      "scenes": [
        "e3_cashier",
        "e3_reflection",
        "e3_rescue_choice",
        "e3_rescue_choice_part1_branch0",
        "e3_rescue_choice_part1_branch1",
        "e3_rescue_choice_part1_branch2",
        "e3_rescue_choice_part2",
        "e3_voice",
        "e3_mara",
        "e3_pixie",
        "e3_double",
        "e3_explain",
        "e3_nika_memory",
        "e3_evidence",
        "e3_evidence_part1_branch0",
        "e3_evidence_part1_branch1",
        "e3_evidence_part1_branch2",
        "e3_evidence_part1_branch3",
        "e3_evidence_part2",
        "e3_record_room",
        "e3_tape_choice",
        "e3_tape_nika",
        "e3_tape_leya",
        "e3_tape_cashier",
        "e3_cassette",
        "e3_cassette_part1_branch0",
        "e3_cassette_part1_branch1",
        "e3_cassette_part2",
        "e3_mara_shift",
        "e3_rest",
        "e3_bond_choice",
        "e3_bond_noel",
        "e3_bond_mara",
        "e3_bond_friends",
        "e3_inscription",
        "e3_pixie_origin",
        "e3_register",
        "e3_witness_choice",
        "e3_witness_leya",
        "e3_witness_other",
        "e3_witness_crew",
        "e3_exit_map",
        "e3_end"
      ]
    },
    {
      "episodeId": "midnight-pulse-s1-e4",
      "previous": "midnight-pulse-s1-e3",
      "previousTerminal": "e3_end",
      "start": "e4_drawer",
      "scenes": [
        "e4_drawer",
        "e4_offer",
        "e4_bargain_choice",
        "e4_dispute",
        "e4_inventory",
        "e4_guests",
        "e4_unlock",
        "e4_unlock_part1_branch0",
        "e4_unlock_part1_branch1",
        "e4_unlock_part1_branch2",
        "e4_unlock_part2",
        "e4_unlock_part3_branch0",
        "e4_unlock_part3_branch1",
        "e4_unlock_part3_branch2",
        "e4_unlock_part3_branch3",
        "e4_unlock_part4",
        "e4_unlock_part5_branch0",
        "e4_unlock_part5_branch1",
        "e4_unlock_part5_branch2",
        "e4_unlock_part5_branch3",
        "e4_unlock_part6",
        "e4_nika",
        "e4_nika_part1_branch0",
        "e4_nika_part1_branch1",
        "e4_nika_terms",
        "e4_double_choice",
        "e4_separate",
        "e4_memory",
        "e4_double_proof",
        "e4_dawn_map",
        "e4_backstage",
        "e4_workers_choice",
        "e4_release_mara",
        "e4_release_noel",
        "e4_release_both",
        "e4_workers_converge",
        "e4_workers_converge_part1_branch0",
        "e4_workers_converge_part1_branch1",
        "e4_workers_converge_part1_branch2",
        "e4_workers_converge_part2",
        "e4_cashier_history",
        "e4_offer_again",
        "e4_route_choice",
        "e4_route_stage",
        "e4_route_stairs",
        "e4_route_cash",
        "e4_exit_inspection",
        "e4_roof",
        "e4_conflict",
        "e4_final"
      ]
    }
  ]
};
function pilotChain(storyId:keyof typeof PILOTS):readonly PilotContinuation[]{
  return [PILOTS[storyId],...(LATER_PUBLISHED[storyId]??[])];
}
type PilotGuardResult={allowed:boolean;error?:'INVALID_PILOT_EPISODE'|'INVALID_PILOT_SCENE'|'PILOT_CONTINUATION_REQUIRED';status?:400|409};
export function pilotEpisodeChainGuard(chain:readonly PilotContinuation[],input:SaveProgressInput,previous:Progress|null):PilotGuardResult{
  if(input.seasonId!=='season-1'||!chain.length)return {allowed:false,error:'INVALID_PILOT_EPISODE',status:400};
  // Original free E1 workflow remains unchanged.
  if(input.episodeId===chain[0].previous)return {allowed:true};
  const contract=chain.find(entry=>entry.episodeId===input.episodeId);
  if(!contract)return {allowed:false,error:'INVALID_PILOT_EPISODE',status:400};
  if(!contract.scenes.includes(input.sceneId)) return {allowed:false,error:'INVALID_PILOT_SCENE',status:400};
  if(previous?.episodeId===contract.episodeId)return {allowed:true};
  if(!previous||previous.storyId!==input.storyId||previous.seasonId!==input.seasonId||
    previous.episodeId!==contract.previous||previous.sceneId!==contract.previousTerminal||
    input.sceneId!==contract.start||!equalInherited(previous,input))return {allowed:false,error:'PILOT_CONTINUATION_REQUIRED',status:409};
  return {allowed:true};
}
export function pilotEpisodeGuard(input:SaveProgressInput,previous:Progress|null):PilotGuardResult{
  if(!isPilotStory(input.storyId)) return {allowed:false};
  return pilotEpisodeChainGuard(pilotChain(input.storyId),input,previous);
}
export function pilotPublishedSceneIds(storyId:keyof typeof PILOTS,episodeId?:string):readonly string[]{return episodeId?pilotChain(storyId).find(c=>c.episodeId===episodeId)?.scenes??[]:PILOTS[storyId].scenes;}

export function pilotChainPurchaseEligible(chain:readonly PilotContinuation[],progress:Progress):boolean{
  return Boolean(chain.length&&((progress.episodeId===chain[0].previous&&progress.sceneId===chain[0].previousTerminal)||
    chain.some(entry=>progress.episodeId===entry.episodeId&&entry.scenes.includes(progress.sceneId))));
}
export function pilotPurchaseEligible(storyId:string,progress:Progress|null):boolean{
  if(!isPilotStory(storyId)||!progress||progress.storyId!==storyId||progress.seasonId!=='season-1')return false;
  return (storyId==='memory-for-two'&&validMemoryE4(progress))||pilotChainPurchaseEligible(pilotChain(storyId),progress);
}
