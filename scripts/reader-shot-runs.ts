/** Review every *structural* branch across scene boundaries. Some flag combinations
 * cannot coexist. The report is a conservative prompt for editorial review.
 * A message page interrupts the reader shot; a camera move does not. */
type Shot = { presentation?: { cg?: string }; background?:string };
type Scene = Shot & { id:string; kind:string; beats?: Shot[]; nextSceneId?: string;
  transitions?: {nextSceneId:string}[];choices?:{nextSceneId:string}[] };
type Book = {scenes: Scene[]};
export function shotRuns(book: Book) {
  const edges = new Map<string,string[]>(), art = new Map<string,string>();
  for (const scene of book.scenes) {
    const beats = scene.beats?.length ? scene.beats : [scene];
    const next = new Set([scene.nextSceneId,...(scene.transitions??[]).map(t=>t.nextSceneId),...(scene.choices??[]).map(c=>c.nextSceneId)]);
    beats.forEach((b,i)=>{
      const key = scene.id+':'+i;
      const frame = b.presentation?.cg ?? scene.presentation?.cg;
      if(scene.kind!=='message' && frame && frame!=='none')art.set(key,frame);
      edges.set(key, i+1<beats.length ? [scene.id+':'+(i+1)] : [...next].filter(Boolean).map(s=>s+':0'));
    });
  }
  const three:string[][]=[], alternating:string[][]=[];
  for(const [a,frame] of art)for (const b of edges.get(a)??[]){
    const second=art.get(b);if(!second)continue;
    for(const c of edges.get(b)??[]){
      if (art.get(c)!==frame) continue;
      if (frame===second) three.push([a,b,c]);
      else for(const d of edges.get(c)??[]) if(art.get(d)===second)alternating.push([a,b,c,d]);
    }
  }
  return {three,alternating};
}
