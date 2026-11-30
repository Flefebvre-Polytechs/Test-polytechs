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
export type BirdRecentEvent={id:string;date:string;time:string;type:HealthEventType|'Type à compléter';level?:BirdLevel};
export type BirdPyramid={
 periods:Record<BirdPeriod,BirdSummary>;
 includesHazardRegister:boolean;
 recent:{from:string;to:string;events:BirdRecentEvent[]};
};
type CountableEvent={id:string;kind:string;date:string|null;time:string|null;created:string;eventType:string|null};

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
 const start=new Date(today+'T00:00:00Z');
 start.setUTCDate(start.getUTCDate()-7);
 const recentFrom=start.toISOString().slice(0,10);
 const recentEvents:Array<BirdRecentEvent&{created:string}>=[];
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
  if(event.date>=recentFrom&&event.date<=today){
   const time=typeof event.time==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(event.time)?event.time:'';
   recentEvents.push({id:event.id,date:event.date,time,type:type??'Type à compléter',level:level?.key,created:event.created||''});
  }
  for(const summary of Object.values(periods)){
   if(event.date<summary.from||event.date>summary.to)continue;
   if(level){summary.counts[level.key]++;summary.total++;}
   else summary.otherEvents++;
  }
 }
 recentEvents.sort((a,b)=>b.date.localeCompare(a.date)||b.time.localeCompare(a.time)
  ||b.created.localeCompare(a.created)||a.id.localeCompare(b.id));
 return {periods,includesHazardRegister,recent:{from:recentFrom,to:today,
  events:recentEvents.map(({id,date,time,type,level})=>({id,date,time,type,level})),
 }};
}
