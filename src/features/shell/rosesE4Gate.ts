// Canonical E4 only. Signed scoped capability still required; E5 remains absent.
export const ROSES_E4_FRONTEND_READY=true;
export function rosesE4ClientCapability(released:unknown,owned:unknown,storyId:unknown,seasonId:unknown,contentReady=ROSES_E4_FRONTEND_READY):boolean{return contentReady&&released===true&&owned===true&&storyId==='house-of-black-roses'&&seasonId==='season-2';}
