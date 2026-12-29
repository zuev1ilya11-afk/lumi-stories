/** Canonical emotional arcs. Keep a single treatment for every beat of a scene
 * and neighboring branches; do not infer music from translated dialogue,
 * camera movements, face poses, or randomization. New episodes can opt into
 * either original score by adding their authored scene IDs here.
 */
export type SceneMood='mood-mystery'|'mood-warm';
const groups:Record<string,{mystery:string;warm:string}>={
 'last-online':{
  mystery:`ep1_soa_ping ep1_soa_first_message ep1_choice_soa_message ep1_soa_tell ep1_soa_hide ep1_soa_reply ep1_after_soa_choice           ep1_old_photo ep1_choice_photo_response ep1_photo_call_junho ep1_photo_save ep1_photo_reply ep1_end_paywall
 ep2_last_call ep2_photo_choice ep2_photo_full ep2_photo_pendant ep2_photo_refuse        ep2_archive_0226 ep2_archive_reflection ep2_archive_deep ep2_archive_caution ep2_soa_door      ep2_lift_checkpoint ep2_lift_yours ep2_lift_his ep2_blocked ep2_confrontation ep2_end
 ep3_viewing ep3_restored ep3_limits ep3_evidence_choice ep3_show_junho ep3_show_taeyun ep3_keep_evidence ep3_soa_pressure
 ep4_night_call ep4_night_corridor ep4_night_exit ep4_junho_after ep4_records_proof ep4_records_suppression      ep4_soa_returns ep4_reply_choice ep4_soa_proof ep4_soa_limit ep4_soa_silent ep4_soa_last ep4_last_note ep4_end
 ep5_registry ep5_han_admission ep5_han_question ep5_ask_silence ep5_ask_soa ep5_ask_account ep5_survival_proof ep5_escape ep5_device ep5_sender_reveal ep5_han_response ep5_han_angry ep5_han_understand ep5_han_evidence ep5_second_copy ep5_statement
 s2e1_01 s2e1_13 s2e1_14 s2e1_15 s2e1_16 s2e1_17 s2e1_18 s2e1_19      s2e1_27 s2e1_28 s2e1_29 s2e1_30 s2e1_31 s2e1_32`,
  warm:`ep1_first_impression_warm ep2_junho_close ep2_junho_distant ep3_breathing ep3_closeness ep3_junho_arrival ep3_junho_close ep3_junho_careful ep3_junho_exit ep3_taeyun_arrival ep3_taeyun_close ep3_taeyun_careful ep3_taeyun_exit ep3_mina_evening
 ep4_closeness_junho ep4_closeness_taeyun ep4_closeness_mina ep4_trust_choice ep4_trust_junho ep4_junho_warm ep4_junho_guarded ep4_trust_taeyun ep4_taeyun_warm ep4_taeyun_guarded ep4_trust_none
 ep5_future_choice ep5_junho_epilogue ep5_junho_music ep5_junho_romance ep5_end_junho ep5_taeyun_epilogue ep5_taeyun_statement ep5_taeyun_romance ep5_end_taeyun ep5_self_epilogue ep5_self_story ep5_self_future ep5_end_self
 s2e1_04 s2e1_05 s2e1_06 s2e1_25 s2e1_25_solo s2e1_25_notes s2e1_25_junho s2e1_25_taeyun s2e1_25_self`
 },
 'house-of-black-roses':{
  mystery:`gothic_ep1_voice gothic_ep1_door_choice gothic_ep1_opened_door gothic_ep1_ignored_door       gothic_ep1_portrait gothic_ep1_portrait_face gothic_ep1_nameplate gothic_ep1_recognition gothic_ep1_adrian_portrait gothic_ep1_end
 gothic_ep2_west_door gothic_ep2_enter_choice gothic_ep2_west_alone gothic_ep2_west_isabel gothic_ep2_west_note gothic_ep2_west_corridor gothic_ep2_first_evelyn_room gothic_ep2_letters gothic_ep2_diary gothic_ep2_diary_choice gothic_ep2_diary_beginning gothic_ep2_diary_final_days gothic_ep2_diary_adrian_entries gothic_ep2_diary_core gothic_ep2_torn_page gothic_ep2_mirror gothic_ep2_end
 gothic_ep3_rose gothic_ep3_rose_choice gothic_ep3_rose_call gothic_ep3_rose_study gothic_ep3_rose_record gothic_ep3_touch gothic_ep3_ball gothic_ep3_promise gothic_ep3_memory_choice gothic_ep3_memory_evelyn gothic_ep3_memory_adrian gothic_ep3_memory_order gothic_ep3_evening gothic_ep3_apparition gothic_ep3_end
 gothic_ep4_power gothic_ep4_hall gothic_ep4_company_choice gothic_ep4_with_adrian gothic_ep4_with_lucian gothic_ep4_with_self           gothic_ep4_crow_seen gothic_ep4_west_1901 gothic_ep4_stop_1901 gothic_ep4_break gothic_ep4_end
 gothic_ep5_voice gothic_ep5_ground_choice gothic_ep5_ground_write gothic_ep5_ground_isabel gothic_ep5_ground_face gothic_ep5_chamber gothic_ep5_last_conversation gothic_ep5_final_choice
 br2e1_letter_adrian br2e1_letter_lucian br2e1_intro_house br2e1_letter_choice br2e1_archive_dates br2e1_archive_warning br2e1_ledger_clue br2e1_ledger_choice br2e1_ledger_read_result br2e1_message_first br2e1_end`,
  warm:`gothic_ep2_isabel_confide gothic_ep2_isabel_support gothic_ep2_isabel_reserve gothic_ep2_isabel_departure gothic_ep3_return_garden gothic_ep3_return_call gothic_ep3_return_record gothic_ep3_return_alone gothic_ep3_adrian_truth gothic_ep3_adrian_choice gothic_ep3_adrian_demand gothic_ep3_adrian_help gothic_ep3_adrian_hide
 gothic_ep5_reunion gothic_ep5_bond_adrian gothic_ep5_bond_lucian gothic_ep5_bond_self gothic_ep5_self_release gothic_ep5_self_epilogue gothic_ep5_end_self gothic_ep5_adrian_release gothic_ep5_adrian_epilogue gothic_ep5_end_adrian gothic_ep5_lucian_release gothic_ep5_lucian_epilogue gothic_ep5_end_lucian
 br2e1_intro_adrian br2e1_intro_lucian br2e1_adrian_talk br2e1_adrian_choice br2e1_adrian_kiss br2e1_adrian_hand br2e1_adrian_distance br2e1_lucian_talk br2e1_lucian_choice br2e1_lucian_kiss br2e1_lucian_notes br2e1_lucian_distance br2e1_night_adrian_stay_result br2e1_night_lucian_stay_result`
 },
 'memory-for-two':{
  mystery:`mem_ep1_verify mem_ep1_quarantine mem_ep1_cooldown mem_ep1_proof mem_ep1_proof_choice mem_ep1_save_private mem_ep1_share_rey mem_ep1_share_kael mem_ep1_signature mem_ep1_warning mem_ep1_end
     mem_ep2_16      mem_ep2_22 mem_ep2_23 mem_ep2_24 mem_ep2_25 mem_ep2_26 mem_ep2_27 mem_ep2_28 mem_ep2_29
     mem_ep3_01 mem_ep3_01_case1 mem_ep3_01_case2 mem_ep3_01_case3 mem_ep3_01_after mem_ep3_07 mem_ep3_08 mem_ep3_10 mem_ep3_11 mem_ep3_12 mem_ep3_13 mem_ep3_14 mem_ep3_14_after mem_ep3_15 mem_ep3_16 mem_ep3_17 mem_ep3_18 mem_ep3_23 mem_ep3_23_case1 mem_ep3_23_case2 mem_ep3_23_case3 mem_ep3_23_after mem_ep3_24 mem_ep3_25 mem_ep3_26 mem_ep3_27 mem_ep3_28 mem_ep3_29`,
  warm:`mem_ep1_wedding mem_ep1_first mem_ep1_restore mem_ep1_kael_detail mem_ep1_kael_choice mem_ep1_listen mem_ep1_show_proof mem_ep1_leave
 mem_ep2_10_listen mem_ep2_10_evidence mem_ep2_10_distance mem_ep2_10 mem_ep2_10_after mem_ep2_11 mem_ep2_12 mem_ep2_13 mem_ep2_14 mem_ep2_15
 mem_ep3_04 mem_ep3_05 mem_ep3_06 mem_ep3_09 mem_ep3_19 mem_ep3_20 mem_ep3_21 mem_ep3_22`
 },
 'white-noise':{mystery:`wn_birthday wn_candle wn_c1b wn_school wn_father wn_company wn_light wn_debt wn_pressure wn_c3 wn_c3c wn_bus wn_warning wn_c5 wn_c5a wn_c5b wn_c5c wn_goodbye wn_last_message wn_end wn2_lab_portrait wn2_lab_public wn2_lab_private wn2_lab_shared wn2_lab_thought wn2_lab_memory1 wn2_lab_memory2 wn2_choice6 wn2_c6c wn2_apartment wn2_choice9 wn2_c9a wn2_c9b wn2_c9c wn2_reflect_accept wn2_reflect_refuse wn2_reflect_stay wn2_evening wn2_evening_known wn2_evening_new wn2_evening_mark wn2_decision wn2_choice8 wn2_c8a wn2_c8b wn2_pool_debt wn2_home_call wn2_pool_end wn2_home_end wn2_pool_final wn2_home_final wn3_start wn3_pool_open wn3_pool_corridor wn3_porch wn3_help wn3_witness_mom wn3_home_open wn3_home_mom wn3_choice10 wn3_report wn3_suspicion wn3_car wn3_hospital_witness wn3_hospital_home wn3_wait wn3_angelina_message wn3_mark_intro wn3_mark_witness wn3_mark_report wn3_mark_suspect wn3_c9_callback wn3_c9_accept wn3_c9_leave wn3_c9_stay wn3_c9_skip wn3_irina wn3_choice11 wn3_disclose_a wn3_a_witness wn3_a_report wn3_a_suspect wn3_disclose_b wn3_b_witness wn3_b_report wn3_b_suspect wn3_b_mark wn3_disclose_c wn3_c_witness wn3_c_report wn3_c_suspect wn3_disclose_end wn3_visit_witness wn3_visit_home wn3_friend_question wn3_friend_b wn3_friend_c wn3_exhibition wn3_exhibit_a wn3_exhibit_b wn3_exhibit_c wn3_cost_callback wn3_cost_accept wn3_cost_stay wn3_mark_money wn3_end`,warm:`wn_angelina wn_c1 wn_c1a wn_cake wn_ribbon wn_bus_stop wn_friend_boundary wn_shelf wn_makeup wn_self_image wn_c2 wn_c2a wn_c2b wn_c2c wn_gul wn_mark wn_photo_talk wn_c3a wn_c3b wn_walk_offer wn_c4 wn_c4a wn_c4b wn_c4c wn_contact wn2_morning wn2_morning_a wn2_morning_b wn2_morning_c wn2_call_friend wn2_friend_c1a wn2_friend_c1b wn2_friend_c5a wn2_friend_c5n wn2_plate wn2_lab wn2_lab_arrival wn2_lab_mark wn2_c6a wn2_c6b wn2_studio wn2_studio_old wn2_studio_q wn2_studio_confession wn2_studio_c4a wn2_studio_c4b wn2_studio_c4c wn2_studio_close wn2_choice7 wn2_c7a wn2_c7b wn2_c7c wn2_c7stay wn2_c7leave wn2_pool wn2_home wn3_morning_home wn3_visit wn3_friend_a wn3_visit_end`},
 'midnight-pulse':{
  mystery:`cold_open     vanish search    mirror_entry mirror_nika rules deal_choice sign refuse escape  call roof reveal_end
         e2_inner e2_labels e2_labels_part1_branch0 e2_labels_part1_branch1 e2_labels_part1_branch2 e2_labels_part2 e2_label_choice e2_copy e2_cut e2_ledger e2_pull e2_corridor e2_corridor_part1_branch0 e2_corridor_part1_branch1 e2_corridor_part2 e2_archive e2_mirror_clock e2_end
         e3_cashier e3_reflection e3_rescue_choice e3_rescue_choice_part2 e3_voice e3_mara e3_pixie e3_double e3_explain e3_evidence e3_evidence_part2 e3_record_room e3_tape_choice e3_tape_nika e3_tape_leya e3_tape_cashier e3_cassette e3_cassette_part2 e3_inscription e3_pixie_origin e3_register e3_witness_choice e3_witness_leya e3_witness_other e3_witness_crew e3_exit_map e3_end`,
  warm:`bar nika_truth dance e2_nika_balcony  e2_dance_noel        e2_noel_truth e3_nika_memory e3_mara_shift e3_rest e3_bond_choice e3_bond_noel e3_bond_mara e3_bond_friends`
 }
};
const moodByStory=new Map<string,Map<string,SceneMood>>();
for(const [story,group] of Object.entries(groups)){
 const scenes=new Map<string,SceneMood>();
 for(const [ids,mood] of [[group.mystery,'mood-mystery'],[group.warm,'mood-warm']] as const)
  for(const id of ids.trim().split(/\s+/))scenes.set(id,mood);
 moodByStory.set(story,scenes);
}
export function musicMood(storyId:string,sceneId:string):SceneMood|undefined{return moodByStory.get(storyId)?.get(sceneId);}
