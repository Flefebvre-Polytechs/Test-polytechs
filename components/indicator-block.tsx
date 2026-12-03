'use client';

import {useEffect,useState} from 'react';
import {MetricChart} from '@/components/metric-chart';
import {DashboardDataEntry} from '@/components/dashboard-data-entry';
import {
  indicatorDaysSince,indicatorFrequencies,indicatorMeasurements,indicatorModels,indicatorOperations,indicatorStatusOptions,
  numericTarget,parisToday,periodMeasurements,targetReached,type Measurement,type Widget,
} from '@/lib/unit-dashboard';

const dateLabel=(date:string)=>new Date(date+'T12:00:00Z').toLocaleDateString('fr-FR',{timeZone:'Europe/Paris'});
const numberLabel=(value:string)=>Number(value.replace(',','.')).toLocaleString('fr-FR',{maximumFractionDigits:4});

export function IndicatorBlock({w,series,boardId,revision,canContribute,canCreateTicket,onSaved}:{
  w:Widget;series?:Measurement[];boardId:string;revision:number;canContribute:boolean;canCreateTicket:boolean;onSaved:()=>void;
}){
  const config=w.indicator;
  const annual=config?.frequency==='year';
  const horizons=annual?[12,36,60]:[1,3,6,12];
  const [months,setMonths]=useState(annual?36:3);
  const [historyOpen,setHistoryOpen]=useState(false);
  const periodKey='polytechs-period-'+boardId+'-'+w.id;
  useEffect(()=>{
    try{
      const saved=Number(sessionStorage.getItem(periodKey));
      if((annual?[12,36,60]:[1,3,6,12]).includes(saved))setMonths(saved);
    }catch{}
  },[periodKey,annual]);

  const today=parisToday();
  const calculation=config?.calculation;
  const history=series??indicatorMeasurements(w);
  const metadata=config&&<>
    <div className="configured-indicator-meta">
      <span>{config.category}</span>
      {config.format!=='days'&&<span>{indicatorFrequencies[config.frequency]}</span>}
      {calculation&&<span>{indicatorModels[calculation.model]} · {indicatorOperations[calculation.operation]}</span>}
    </div>
    {config.description&&<p className="board-muted">{config.description}</p>}
  </>;
  const entry=canContribute&&<DashboardDataEntry id={boardId} revision={revision} widgets={[w]} onSaved={onSaved} todayOnly/>;

  if(config?.format==='days'){
    const date=config.startDate!;
    const days=indicatorDaysSince(date,today);
    return <>
      {metadata}
      <div className="indicator-day-count"><b>{days}</b> {days===1?'jour':'jours'}</div>
      <p className="board-muted">{date>today?'Départ prévu le ':'Depuis le '}<time dateTime={date}>{dateLabel(date)}</time></p>
    </>;
  }
  if(config?.format==='status'){
    const rows=history.filter(row=>row.date<=today);
    const latest=rows.at(-1);
    const options=indicatorStatusOptions(w);
    const status=options.find(option=>option.value===latest?.value);
    return <>
      {metadata}
      {status&&latest?<>
        <div className="indicator-status" data-tone={status.tone}>{status.label}</div>
        <p className="board-muted"><time dateTime={latest.date}>{dateLabel(latest.date)}</time>{latest.text&&' · '+latest.text}</p>
      </>:<p className="board-muted">Aucun statut renseigné.</p>}
      {entry}
      {rows.length>1&&<details className="widget-settings" onToggle={event=>setHistoryOpen(event.currentTarget.open)}>
        <summary>Historique des statuts</summary>
        {historyOpen&&<ul className="indicator-status-history">{[...rows].reverse().map(row=>{
          const option=options.find(item=>item.value===row.value);
          return <li key={row.date}>
            <time dateTime={row.date}>{dateLabel(row.date)}</time>
            {option&&<span className="indicator-status" data-tone={option.tone}>{option.label}</span>}
            {row.text&&<span>{row.text}</span>}
          </li>;
        })}</ul>}
      </details>}
    </>;
  }

  const measurements=periodMeasurements(w,months,today,history);
  const legacyRows=w.rows?.length?w.rows:[['Mesure',w.value]].filter(row=>row[1]?.trim());
  const points=history.length?measurements.map(row=>({label:dateLabel(row.date),value:Number(row.value.replace(',','.'))})):
    config?[]:legacyRows.map(row=>({label:row[0],value:Number(row[1]?.replace(',','.'))})).filter(point=>Number.isFinite(point.value));
  const target=numericTarget(w.target);
  const latest=measurements.at(-1);
  const outside=latest&&target!==undefined&&!targetReached(Number(latest.value.replace(',','.')),target,w.targetDirection);
  const ticketLink='/tickets?'+new URLSearchParams({new:'1',indicatorBoard:boardId,indicatorId:w.id,measurementDate:latest?.date||''});

  return <>
    {metadata}
    <div className="indicator-controls">
      <label>Période <select aria-label={'Période · '+w.title} value={months} onChange={event=>{
        const value=Number(event.target.value);
        setMonths(value);
        try{sessionStorage.setItem(periodKey,String(value));}catch{}
      }}>{horizons.map(value=><option key={value} value={value}>{value>=12?value/12+(value===12?' an':' ans'):value+' mois'}</option>)}</select></label>
      {entry}
    </div>
    {latest&&<div className="indicator-latest" style={{color:target===undefined?undefined:outside?'#b91c1c':'#15803d'}}>
      <strong>{calculation?numberLabel(latest.value):latest.value} <small>{w.unit}</small></strong>
      <time dateTime={latest.date}>{dateLabel(latest.date)}</time>
    </div>}
    {outside&&<div className="indicator-ticket-reminder" role="status">
      {canCreateTicket?<a href={ticketLink} className="indicator-ticket-link" title="Objectif non atteint. Ouvrir un ticket.">
        <span className="indicator-ticket-pulse" aria-hidden="true">🎫</span><span>Ouvrir un ticket</span>
      </a>:<span>🎫 Objectif non atteint. Prévenez le coordinateur de l’équipe.</span>}
    </div>}
    {!history.length&&!config&&<p className="board-muted">Les données non datées restent affichées. Saisissez une mesure datée pour commencer le suivi.</p>}
    {!points.length&&(config||history.length)?<p className="board-muted">
      {calculation&&!history.length?'Le calcul apparaîtra avec les mesures sources.':'Aucune mesure sur cette période.'}
    </p>:<MetricChart title={w.title} points={points} mode={w.chartType} accent={w.accent}
      target={target} targetDirection={w.targetDirection} unit={w.unit}
      caption={history.length?'Historique des mesures':'Indicateur saisi manuellement'} details={w.text}/>}
    <p className="board-muted">{w.unit||'Valeur'}{w.target?' · Objectif '+(w.targetDirection==='at-most'?'≤ ':'≥ ')+w.target:''}</p>
  </>;
}
