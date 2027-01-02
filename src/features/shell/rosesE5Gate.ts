// Canonical final content; signed capability still required.
export const ROSES_E5_FRONTEND_READY=true;
export function rosesE5ClientCapability(released:unknown,owned:unknown,storyId:unknown,seasonId:unknown,contentReady=ROSES_E5_FRONTEND_READY):boolean{return contentReady&&released===true&&owned===true&&storyId==='house-of-black-roses'&&seasonId==='season-2';}
