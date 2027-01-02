import type {Episode} from '../story/schema';
import {type EpisodeTranslation,applyEpisodeTranslation} from './content';
import type {Language} from './language';
type TranslationFile=EpisodeTranslation&{status:'reviewed'|'editorial-draft';language:Language;sourceSha256:string};
type Variant={episode:Episode;language:Language;status:'original'|'reviewed'|'preview'|'fallback'};
const approved=import.meta.glob<TranslationFile>('./approved/*.json',{import:'default',eager:true});
const drafts=import.meta.env.DEV && import.meta.env.VITE_LUMI_TRANSLATION_PREVIEW==='1'
 ? import.meta.glob<TranslationFile>('./preview/*.json',{import:'default',eager:true}) : {};
export function episodeTextVariant(original:Episode,language:Language):Variant{
 if(language==='ru')return {episode:original,language:'ru',status:'original'};
 const filename=original.id+'.'+language+'.json';
 const official=approved['./approved/'+filename];
 const preview=drafts['./preview/'+filename];
 const pack=official?.status==='reviewed'?official:preview?.status==='editorial-draft'?preview:undefined;
 if(!pack||pack.language!==language)return {episode:original,language:'ru',status:'fallback'};
 try{return {episode:applyEpisodeTranslation(original,pack),language,status:pack.status==='reviewed'?'reviewed':'preview'};}
 catch{return {episode:original,language:'ru',status:'fallback'};}
}
