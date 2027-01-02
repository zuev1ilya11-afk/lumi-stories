import type {StoryCatalogEntry} from '../story/catalog';
import {translateText,type Language} from './language';
export function localizedStory(source:StoryCatalogEntry,language:Language):StoryCatalogEntry{
 if(language==='ru')return source;
 const t=(s:string)=>translateText(s,language);
 return {...source,title:t(source.title),description:t(source.description),genre:source.genre?t(source.genre):undefined,seasonLabel:t(source.seasonLabel),episodes:source.episodes.map(episode=>({...episode,title:t(episode.title)}))};
}
