/** Choose environmental movement without touching the story text or its graph.
 * Explicit weather wins; don't scatter effects over important evidence closeups.
 */
export function stageAtmosphere(background:string|undefined,ambient:string|undefined, camera:string|undefined, sceneId:string,location?:string):'rain'|'dust'|'daylight'|'city'|'holo'|'neon'|'none' {
  if (!background || camera==='extreme-close' ||
      /(?:photo|diary|document|registry|contract|evidence|letter|writing|phone|torn_page|receipt|mirror|archive_0226|last_call|card)/i.test(background+' '+sceneId)) return 'none';
  if (ambient==='rain') return 'rain';
  if (ambient==='dust') return 'dust';
  if (/midnight-pulse\/.*(?:dancefloor|noel-stage|mara|bar|entrance|escape)\.webp$/i.test(background)) return 'neon';
  if (/memory-for-two\//i.test(background) && (/(?:lab|station|archive)\.webp$/i.test(background)||/лаборатор|станци|архив/iu.test(location??''))) return 'holo';
  if (/(?:cafe|classroom|campus|morning|garden|wedding|sunlight|university)/i.test(background)) return 'daylight';
  if (/(?:city|rooftop|night|evening|backstage|hallway|archive|legal-office)/i.test(background)) return 'city';
  return 'none';
}
