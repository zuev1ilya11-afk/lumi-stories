/**
 * Foreground silhouettes are authored in the original 2:3 artwork's coordinates,
 * rather than viewport coordinates. The camera scales all layers together.
 * No episode graph or translation source is changed.
 */
const foregroundMasks: Record<string,string> = {
  'v2/backgrounds/cafe.webp': 'polygon(0 76%, 22% 72%, 30% 69%, 31% 62%, 34% 59%, 39% 58%, 46% 60%, 48% 65%, 47% 69%, 67% 67%, 77% 66%, 79% 59%, 80% 56%, 85% 55%, 92% 56%, 95% 60%, 95% 65%, 100% 65%, 100% 100%, 0 100%)',
  'v2/backgrounds/classroom.webp': 'polygon(0 62%, 8% 60%, 17% 61%, 20% 65%, 29% 66%, 42% 63%, 56% 64%, 75% 65%, 100% 67%, 100% 100%, 0 100%)',
  'v2/backgrounds/room.webp': 'polygon(0 51%, 8% 54%, 14% 58%, 16% 65%, 27% 68%, 40% 69%, 70% 70%, 86% 69%, 88% 66%, 92% 66%, 94% 69%, 100% 67%, 100% 100%, 0 100%)',
  'ep2/backgrounds/morning-room.webp': 'polygon(0 51%, 8% 54%, 14% 58%, 16% 65%, 27% 68%, 40% 69%, 70% 70%, 86% 69%, 88% 66%, 92% 66%, 94% 69%, 100% 67%, 100% 100%, 0 100%)',
  'ep4/backgrounds/morning-room.webp': 'polygon(0 51%, 8% 54%, 14% 58%, 16% 65%, 27% 68%, 40% 69%, 70% 70%, 86% 69%, 88% 66%, 92% 66%, 94% 69%, 100% 67%, 100% 100%, 0 100%)',
  'ep2/backgrounds/backstage.webp': 'polygon(52% 100%, 52% 73%, 65% 69%, 76% 65%, 88% 62%, 100% 60%, 100% 100%)',
  'ep2/backgrounds/event-hall.webp': 'polygon(0 74%, 12% 74%, 18% 78%, 42% 80%, 48% 82%, 73% 80%, 86% 83%, 100% 83%, 100% 100%, 0 100%)',
};
export function stageDepth(background:string|undefined, characterCount:number, cg:boolean) {
  const match=background?.match(/\/assets\/last-online\/(.+)$/);
  if (!match || cg || !characterCount) return undefined;
  const key=match[1];
  const light=/(?:cafe|classroom|campus|morning-room)\.webp$/.test(key)?'daylight':/(?:archive|rooftop|hallway|room|legal-office|piano-evening)\.webp$/.test(key)?'night':'indoor';
  return { foreground: foregroundMasks[key], count: Math.min(characterCount,3), light, campus:key==='v2/backgrounds/campus.webp' };
}
