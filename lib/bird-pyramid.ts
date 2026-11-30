import {classifyHealthEvent,healthEventKind,type HealthEventType} from './health-events';
import {validDate} from './hub';
import {monthsBefore} from './unit-dashboard';

export const birdLevels=[
 {key:'ata',type:'Accident avec arrêt',code:'ATA'},
 {key:'atsa',type:'Accident sans arrêt',code:'ATSA'},
 {key:'first-aid',type:'Premier soin'},
 {key:'near-miss',type:'Presque-accident'},
 {key:'hazard',type:'Situation dangereuse'},
] as const satisfies readonly {key:string;type:HealthEventType;code?:string}[];

export const birdPeriods=[
 {id:'year',label:'Année en cours'},
 {id:'previous',label:'N−1'},
 {id:'12m',label:'12 mois glissants'},
 {id:'6m',label:'6 mois glissants'},
] as const;

export type BirdPeriod=typeof birdPeriods[number]['id'];
type BirdLevel=typeof birdLevels[number]['key'];
type BirdCounts=Record<BirdLevel,number>;
export type BirdSummary={from:string;to:string;counts:BirdCounts;total:number;otherEvents:number};
export type BirdPyramid={periods:Record<BirdPeriod,BirdSummary>;includesHazardRegister:boolean};
type CountableEvent={kind:string;date:string|null;eventType:string|null};

export function birdPeriodBounds(today:string){
 const year=today.slice(0,4),previous=Number(year)-1;
 return {
  year:{from:year+'-01-01',to:today},
  previous:{from:previous+'-01-01',to:previous+'-12-31'},
  '12m':{from:monthsBefore(today,12),to:today},
  '6m':{from:monthsBefore(today,6),to:today},
 } satisfies Record<BirdPeriod,{from:string;to:string}>;
}

export function summarizeBirdEvents(events:CountableEvent[],today:string,includesHazardRegister:boolean):BirdPyramid{
 const bounds=birdPeriodBounds(today);
 const empty=(period:BirdPeriod):BirdSummary=>({
  ...bounds[period],counts:{ata:0,atsa:0,'first-aid':0,'near-miss':0,hazard:0},total:0,otherEvents:0,
 });
 const periods={year:empty('year'),previous:empty('previous'),'12m':empty('12m'),'6m':empty('6m')};
 for(const event of events){
  if(typeof event.date!=='string'||!validDate(event.date))continue;
  const isHazard=event.kind==='Situations dangereuses'||event.kind==='Incident';
  if(event.kind!==healthEventKind&&!(isHazard&&includesHazardRegister))continue;
  const type=isHazard?'Situation dangereuse':classifyHealthEvent(typeof event.eventType==='string'?event.eventType:'');
  const level=birdLevels.find(item=>item.type===type);
  for(const summary of Object.values(periods)){
   if(event.date<summary.from||event.date>summary.to)continue;
   if(level){summary.counts[level.key]++;summary.total++;}
   else summary.otherEvents++;
  }
 }
 return {periods,includesHazardRegister};
}
