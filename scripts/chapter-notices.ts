import {readFileSync,writeFileSync,renameSync} from 'node:fs';
import {planChapterDispatch,simulateChapterDispatch} from './chapter-notice-plan.ts';
const args=process.argv.slice(2);
if(args.length<1||args.length>2||(args.length===2&&args[1]!=='--simulate'))throw Error('Usage: node --experimental-strip-types scripts/chapter-notices.ts SYNTHETIC.json [--simulate]');
const path=args[0];
const data=JSON.parse(readFileSync(path,'utf8'));
if(!Array.isArray(data.subscriptions)||!Array.isArray(data.ledger)||data.fixture!=='synthetic-only')throw Error('SYNTHETIC_DATA_ONLY');
const now=new Date().toISOString();
if(args.length===1){
 console.log(JSON.stringify({dryRun:true,simulated:0,planned:planChapterDispatch(data.release,data.subscriptions,data.ledger,now).length}));
}else{
 // A human-invoked single-process sandbox simulation. This is not a real sender.
 // Only the synthetic fixture ledger is updated; duplicate chapter keys are skipped.
 const result=simulateChapterDispatch(data.release,data.subscriptions,data.ledger,now);
 const temporary=path+'.tmp';
 writeFileSync(temporary,JSON.stringify({...data,ledger:result.ledger},null,2),{flag:'wx'});
 renameSync(temporary,path);
 console.log(JSON.stringify({dryRun:false,simulated:result.simulated,sent:0}));
}
