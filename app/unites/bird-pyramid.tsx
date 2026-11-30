'use client';

import {useEffect,useState} from 'react';
import {ArrowUpRight,CalendarDays,ChevronRight,RefreshCw,ShieldCheck} from 'lucide-react';
import {birdLevels,birdPeriods,type BirdPeriod,type BirdPyramid} from '@/lib/bird-pyramid';
import './bird-pyramid.css';

const dateFormat=new Intl.DateTimeFormat('fr-FR',{day:'numeric',month:'short',year:'numeric',timeZone:'Europe/Paris'});
const formatDate=(date:string)=>dateFormat.format(new Date(date+'T12:00:00Z'));
const shortDateFormat=new Intl.DateTimeFormat('fr-FR',{day:'numeric',month:'short',timeZone:'Europe/Paris'});
const shortDate=(date:string)=>shortDateFormat.format(new Date(date+'T12:00:00Z'));

function BirdRecentEvents({recent}:{recent:BirdPyramid['recent']}){
 return <section className="bird-recent" aria-labelledby="bird-recent-title">
  <div className="bird-recent-header">
   <div>
    <h3 id="bird-recent-title">Événements récents</h3>
    <p>Du <time dateTime={recent.from}>{shortDate(recent.from)}</time> au <time dateTime={recent.to}>{shortDate(recent.to)}</time></p>
   </div>
   <span className="bird-recent-window">J−7</span>
  </div>
  {recent.events.length?<ol className="bird-recent-list" aria-label="Derniers événements, du plus récent au plus ancien">
   {recent.events.map(event=><li key={event.id}>
    <a className="bird-recent-link" data-tier={event.level} href={'/qse?record='+encodeURIComponent(event.id)}>
     <span className="bird-recent-dot" aria-hidden="true"/>
     <strong>{event.type}</strong>
     <time dateTime={event.date+(event.time?'T'+event.time:'')}>{shortDate(event.date)}{event.time&&<small>{event.time}</small>}</time>
     <ChevronRight size={15} aria-hidden="true"/>
    </a>
   </li>)}
  </ol>:<p className="bird-recent-empty">Aucun événement sur cette période.</p>}
 </section>;
}

export function BirdPyramidWidget({refresh}:{refresh:number}){
 const [period,setPeriod]=useState<BirdPeriod>('year');
 const [data,setData]=useState<BirdPyramid|null>(null),[error,setError]=useState(''),[attempt,setAttempt]=useState(0);
 useEffect(()=>{
  let request:AbortController|undefined;
  async function load(){
   request?.abort();
   const controller=new AbortController();
   request=controller;
   try{
    const response=await fetch('/api/records/health-pyramid',{signal:controller.signal,cache:'no-store'});
    if(controller.signal.aborted)return;
    if(response.status===403||response.status===401){setData(null);setError('');return;}
    if(!response.ok)throw Error('La pyramide de Bird est temporairement indisponible.');
    const next=await response.json() as BirdPyramid;
    if(!controller.signal.aborted){setData(next);setError('');}
   }catch(e){
    if(!controller.signal.aborted){setData(null);setError((e as Error).message);}
   }
  }
  void load();
  window.addEventListener('focus',load);
  return ()=>{window.removeEventListener('focus',load);request?.abort();};
 },[refresh,attempt]);

 if(!data&&!error)return null;
 const summary=data?.periods[period];
 return <section className="bird-panel" aria-labelledby="bird-title">
  <header className="bird-header">
   <span className="bird-icon"><ShieldCheck size={23} aria-hidden="true"/></span>
   <div><h2 id="bird-title">Pyramide de Bird</h2>
    {summary&&<p aria-live="polite"><CalendarDays size={14} aria-hidden="true"/>
     Du <time dateTime={summary.from}>{formatDate(summary.from)}</time> au <time dateTime={summary.to}>{formatDate(summary.to)}</time>
    </p>}
   </div>
   {data&&<div className="bird-periods" role="group" aria-label="Période de la pyramide">
    {birdPeriods.map(({id,label})=><button type="button" key={id} aria-pressed={period===id} onClick={()=>setPeriod(id)}>
     {label}{id==='previous'&&<span> · {data.periods.previous.from.slice(0,4)}</span>}
    </button>)}
   </div>}
  </header>
  {error&&<div className="bird-error" role="alert">{error}
   <button type="button" className="outline" onClick={()=>setAttempt(value=>value+1)}><RefreshCw size={14}/> Réessayer</button>
  </div>}
  {data&&summary&&<div className="bird-content">
   <ol className="bird-levels" aria-label="Événements par catégorie" aria-live="polite">
    {birdLevels.map(level=><li className="bird-tier" data-tier={level.key} key={level.key}>
     <span className="bird-tier-label">{level.type}{'code' in level&&<span className="bird-tier-code">{level.code}</span>}</span>
     <strong>{summary.counts[level.key].toLocaleString('fr-FR')}</strong>
    </li>)}
   </ol>
   <aside className="bird-summary">
    <div aria-live="polite" className="bird-total">
     <strong>{summary.total.toLocaleString('fr-FR')}</strong>
     <span>{summary.total===1?'Événement dans la pyramide':'Événements dans la pyramide'}</span>
    </div>
    {summary.otherEvents>0&&<div className="bird-other" aria-live="polite">
     <strong>{summary.otherEvents.toLocaleString('fr-FR')}</strong>
     <span>{summary.otherEvents===1?'Autre événement hors pyramide':'Autres événements hors pyramide'}</span>
    </div>}
    <BirdRecentEvents recent={data.recent}/>
    <div className="bird-links">
     <a href="/qse">Registre des événements <ArrowUpRight size={15} aria-hidden="true"/></a>
     {data?.includesHazardRegister&&<a href={'/qse#'+encodeURIComponent('Situations dangereuses')}>Situations dangereuses <ArrowUpRight size={15} aria-hidden="true"/></a>}
    </div>
   </aside>
  </div>}
 </section>;
}
