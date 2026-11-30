import type {Account} from '@/lib/access';
import {gmaoTicketReader} from '@/lib/gmao-server';
import {
 causeTreeLinksByEffect,causeTreeOutcomeId,causeTreeReachableFacts,eightDRootCauses,ticketAnalysisError,
 ticketAnalysisMethods,ticketFiveWhyCauses,ticketIshikawaFamilies,type Ticket,type TicketAnalysis,
} from '@/lib/hub';
import {accessibleTeams,teamContentVisible} from '@/lib/team-access';

export type HealthTicketFollowup={
 id:string;
 revision:number;
 status:string;
 analysis:{method:string;causes:string[];total:number}|null;
 actions:{done:number;total:number};
};

function whyTexts(analysis:TicketAnalysis){
 const nodes=ticketFiveWhyCauses(analysis);
 return [...nodes.map(node=>node.conclusion||''),...nodes.map(node=>node.answer)];
}

function causeTexts(analysis:TicketAnalysis):string[]{
 const {method,values,causeTree}=analysis;
 if(method==='5p')return whyTexts(analysis);
 if(method==='ishikawa')return [values.cause,...ticketIshikawaFamilies.map(([key])=>values[key])];
 if(method==='8d')return [values.rootDetails,values.d4,...whyTexts(analysis),
  ...eightDRootCauses.filter(([key])=>key!=='other'&&values['root-'+key]==='Oui').map(([,label])=>label)];
 if(method==='arbre-causes'&&causeTree){
  const confirmed=causeTreeLinksByEffect(causeTree.links.filter(link=>!link.uncertain));
  const connected=causeTreeReachableFacts(confirmed,causeTreeOutcomeId);
  return causeTree.facts.filter(fact=>connected.has(fact.id)).map(fact=>fact.text);
 }
 return [];
}

function describeAnalysis(analysis:TicketAnalysis|undefined):HealthTicketFollowup['analysis']{
 if(!analysis||ticketAnalysisError(analysis))return null;
 const texts=[...new Set(causeTexts(analysis).map(text=>text?.trim()).filter(Boolean))];
 if(!texts.length)return null;
 return {method:ticketAnalysisMethods[analysis.method].label,total:texts.length,
  causes:texts.slice(0,3).map(text=>text.length<=280?text:text.slice(0,279)+'…')};
}

export async function healthTicketFollowups(db:D1Database,user:Account,ticketIds:readonly string[]){
 const ids=[...new Set(ticketIds.filter(Boolean))];
 if(!ids.length)return [];
 const [rows,allowed]=await Promise.all([
  db.prepare('SELECT id,data,revision FROM hub_tickets WHERE id IN (SELECT value FROM json_each(?))')
   .bind(JSON.stringify(ids)).all<{id:string;data:string;revision:number}>(),
  user.role==='admin'?new Set<string>():accessibleTeams(user),
 ]);
 const followups:HealthTicketFollowup[]=[];
 for(const row of rows.results){
  let ticket:Ticket;
  try{ticket=JSON.parse(row.data);}catch{continue;}
  if(!ticket||!Array.isArray(ticket.teams))continue;
  if(!teamContentVisible(allowed,ticket.teams,user.role==='admin')&&
   !(ticket.gmaoOrderId&&await gmaoTicketReader(user,row.id)))continue;
  const actions=Array.isArray(ticket.actions)?ticket.actions:[];
  followups.push({id:row.id,revision:row.revision,status:ticket.archivedAt?'Archivé':ticket.status,
   analysis:describeAnalysis(ticket.analysis),actions:{done:actions.filter(action=>action?.done===true).length,total:actions.length}});
 }
 return followups;
}
