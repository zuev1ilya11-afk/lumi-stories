import { applyChoice, getAvailableChoices, resolveNextScene } from './engine.ts';
import type { Episode, Scene, StoryState } from './schema.ts';

export type ValidationIssueCode =
  | 'MISSING_START_SCENE'
  | 'MISSING_SCENE_REFERENCE'
  | 'UNREACHABLE_REQUIRED_SCENE'
  | 'NON_TERMINATING_PATH';

export type ValidationIssue = {
  code: ValidationIssueCode;
  message: string;
  sceneId?: string;
};

export type PathResult = {
  sceneIds: string[];
  terminal: boolean;
  state: StoryState;
  reason?: 'missing_scene' | 'dead_end' | 'cycle' | 'path_limit';
};

const ZERO_STATE: StoryState = {
  junhoScore: 0,
  taeyunScore: 0,
  truthScore: 0,
  riskScore: 0,
  flags: {},
};

function references(scene: Scene): string[] {
  return [
    ...(scene.nextSceneId ? [scene.nextSceneId] : []),
    ...(scene.choices ?? []).map((choice) => choice.nextSceneId),
    ...(scene.transitions ?? []).map((transition) => transition.nextSceneId),
  ];
}

function reachableSceneIds(episode: Episode): Set<string> {
  const byId = new Map(episode.scenes.map((scene) => [scene.id, scene]));
  const visited = new Set<string>();
  const queue = [episode.startSceneId];
  while (queue.length > 0) {
    const id = queue.shift()!;
    if (visited.has(id)) continue;
    const scene = byId.get(id);
    if (!scene) continue;
    visited.add(id);
    for (const next of references(scene)) {
      if (!visited.has(next)) queue.push(next);
    }
  }
  return visited;
}

export function enumeratePaths(
  episode: Episode,
  initialState: StoryState,
): PathResult[] {
  const byId = new Map(episode.scenes.map((scene) => [scene.id, scene]));
  const results: PathResult[] = [];
  const maxDepth = Math.max(episode.scenes.length * 3, 12);
  const maxPaths = 10_000;

  function visit(sceneId: string, state: StoryState, path: string[]): void {
    if (results.length >= maxPaths) return;
    if (path.length >= maxDepth) {
      results.push({ sceneIds: path, terminal: false, state, reason: 'path_limit' });
      return;
    }
    if (path.includes(sceneId)) {
      results.push({ sceneIds: [...path, sceneId], terminal: false, state, reason: 'cycle' });
      return;
    }

    const scene = byId.get(sceneId);
    if (!scene) {
      results.push({ sceneIds: [...path, sceneId], terminal: false, state, reason: 'missing_scene' });
      return;
    }
    const nextPath = [...path, scene.id];
    if (scene.kind === 'terminal') {
      results.push({ sceneIds: nextPath, terminal: true, state });
      return;
    }

    const choices = getAvailableChoices(scene, state);
    if ((scene.choices?.length ?? 0) > 0 && choices.length > 0) {
      for (const choice of choices) visit(choice.nextSceneId, applyChoice(state, choice), nextPath);
      return;
    }

    const nextSceneId = resolveNextScene(scene, state);
    if (!nextSceneId) {
      results.push({ sceneIds: nextPath, terminal: false, state, reason: 'dead_end' });
      return;
    }
    visit(nextSceneId, state, nextPath);
  }

  visit(episode.startSceneId, {
    ...initialState,
    flags: { ...initialState.flags },
  }, []);
  return results;
}

// This continuation is opened with a frozen E1 snapshot. A missing decision
// must stop on its specific recovery screen, never grant a completed chapter.
function validateWhiteNoiseContinuation(episode: Episode): ValidationIssue[] {
  const fail=(message:string):ValidationIssue[]=>[{code:'NON_TERMINATING_PATH',message}];
  const walk=(flags:StoryState['flags'])=>enumeratePaths(episode,{...ZERO_STATE,flags});
  const guards:[StoryState['flags'],string,number][]=[
    [{},'wn_s2e2_context_hold',1],
    [{wn_s2_photo1:'credit'},'wn_s2e2_context_hold_friday',9],
    [{wn_s2_photo1:'record',wn_s2_plan1:'delay'},'wn_s2e2_context_hold_friday',9],
    [{wn_s2_photo1:'record',wn_s2_plan1:'delay',wn_c22:'C'},'wn_s2e2_context_hold_contact',9],
  ];
  for (const [flags,id,count] of guards) {
    const paths=walk(flags);
    const guard=episode.scenes.find(s=>s.id===id);
    if(!guard||guard.kind!=='narrative'||references(guard).length!==0||paths.length!==count||
       paths.some(p=>p.terminal||p.reason!=='dead_end'||p.sceneIds.at(-1)!==id)) {
      return fail('Missing E1 decision must stop at '+id+' without completing E2');
    }
  }
  const variants:StoryState['flags'][]=[
    {wn_c6:'A',wn_c8:'A',wn_c10:'A',wn_c11:'A',wn_c12:'A'},
    {wn_c6:'B',wn_c8:'B',wn_c10:'B',wn_c11:'B',wn_c12:'B'},
    {wn_c6:'C',wn_c8:'C',wn_c10:'C',wn_c11:'C',wn_c12:'C'},
    {wn_s2_context_c6:'B',wn_s2_context_c8:'A'},
    {},
  ];
  const expected=['written','off','decline'].flatMap(a=>['review','space','honest'].map(b=>a+'|'+b));
  for (const photo of ['remove','credit','record']) for (const plan of ['keep','delay'])
  for (const contact of ['text','public','later']) for (const c22 of ['A','B','C'])
  for (const c22Key of ['wn_c22','wn_s2_context_c22']) for(const variant of variants) {
    const flags:StoryState['flags']={...variant,[c22Key]:c22,wn_s2_photo1:photo,wn_s2_plan1:plan,wn_s2_contact1:contact};
    const paths=walk(flags);
    const invalid=paths.find(p=>!p.terminal || p.sceneIds.at(-1)!=='wn_s2e2_end');
    const pairs=new Set(paths.map(p=>p.state.flags.wn_s2_record2+'|'+p.state.flags.wn_s2_friend2));
    if(invalid||paths.length!==expected.length||expected.some(x=>!pairs.has(x))){
      return fail('Confirmed E1 context must lead to all nine E2 outcomes: '+JSON.stringify(flags)+' '+(invalid?.sceneIds.join(' -> ')??''));
    }
  }
  return [];
}

export function validateEpisode(episode: Episode): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const byId = new Map(episode.scenes.map((scene) => [scene.id, scene]));
  if (!byId.has(episode.startSceneId)) {
    issues.push({
      code: 'MISSING_START_SCENE',
      message: `Start scene does not exist: ${episode.startSceneId}`,
      sceneId: episode.startSceneId,
    });
  }

  for (const scene of episode.scenes) {
    for (const target of references(scene)) {
      if (!byId.has(target)) {
        issues.push({
          code: 'MISSING_SCENE_REFERENCE',
          message: `${scene.id} points to missing scene ${target}`,
          sceneId: scene.id,
        });
      }
    }
  }

  const reachable = reachableSceneIds(episode);
  for (const requiredSceneId of episode.requiredSceneIds ?? []) {
    if (!reachable.has(requiredSceneId)) {
      issues.push({
        code: 'UNREACHABLE_REQUIRED_SCENE',
        message: `Required scene is unreachable: ${requiredSceneId}`,
        sceneId: requiredSceneId,
      });
    }
  }

  if (byId.has(episode.startSceneId)) {
    if (episode.id === 'white-noise-s2-e2') return issues.concat(validateWhiteNoiseContinuation(episode));
    const paths = enumeratePaths(episode, ZERO_STATE);
    const failed = paths.find((path) => !path.terminal);
    if (failed) {
      issues.push({
        code: 'NON_TERMINATING_PATH',
        message: `Path does not reach a terminal scene (${failed.reason ?? 'unknown'}): ${failed.sceneIds.join(' -> ')}`,
        sceneId: failed.sceneIds.at(-1),
      });
    }
  }

  return issues;
}
