'use client';

import {useEffect,useState} from 'react';
import {Dialog,DialogContent,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import {ConfirmDialog} from '@/components/confirm-dialog';
import {hubRequest} from '@/lib/hub-request';
import {
  indicatorFrequency,indicatorMeasurements,indicatorPeriodStart,indicatorStatusOptions,isManualIndicator,parisToday,
  type Measurement,type Widget,
} from '@/lib/unit-dashboard';

type Entry=Measurement&{id:string;title:string};

export function DashboardDataEntry({id,revision,widgets,onSaved,todayOnly=false}:{
  id:string;revision:number;widgets:Widget[];onSaved:()=>void;todayOnly?:boolean;
}){
  const [open,setOpen]=useState(false);
  const [values,setValues]=useState<Entry[]>([]);
  const [baseline,setBaseline]=useState<Entry[]>([]);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [confirmClose,setConfirmClose]=useState(false);
  const changed=values.filter((value,index)=>{
    const previous=baseline[index];
    return !previous||previous.value!==value.value||previous.date!==value.date||previous.text!==value.text;
  });
  const dirty=open&&changed.length>0;
  useEffect(()=>{
    if(!dirty)return;
    const guard=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue='';};
    window.addEventListener('beforeunload',guard);
    return()=>window.removeEventListener('beforeunload',guard);
  },[dirty]);

  const indicators=widgets.filter(isManualIndicator);
  if(!indicators.length)return null;

  function openEntry(){
    const today=parisToday();
    const entries=indicators.map(w=>{
      const date=indicatorPeriodStart(today,indicatorFrequency(w));
      const existing=todayOnly?indicatorMeasurements(w).find(row=>row.date===date):w;
      return {id:w.id,title:w.title,date:existing?.date||date,value:existing?.value||'',text:existing?.text||''};
    });
    setValues(entries);
    setBaseline(entries);
    setError('');
    setOpen(true);
  }

  function update(entryId:string,patch:Partial<Measurement>){
    setValues(items=>items.map(item=>item.id===entryId?{...item,...patch}:item));
  }

  async function save(){
    if(!changed.length||busy)return;
    setBusy(true);
    setError('');
    try{
      await hubRequest('/api/dashboards',{action:'indicator-values',id,revision,values:changed.map(({title,...entry})=>entry)});
      setOpen(false);
      onSaved();
    }catch(error){setError((error as Error).message);}
    finally{setBusy(false);}
  }

  const buttonLabel=todayOnly
    ?indicatorFrequency(indicators[0])==='day'?'Saisir aujourd’hui':'Renseigner la période'
    :'Renseigner les indicateurs';
  return <>
    <button className="outline" type="button" onClick={openEntry}>{buttonLabel}</button>
    <Dialog open={open} onOpenChange={next=>{if(!busy){if(!next&&dirty)setConfirmClose(true);else setOpen(next);}}}>
      <DialogContent className="team-settings-dialog">
        <DialogTitle>Saisie des indicateurs</DialogTitle>
        <DialogDescription>Une nouvelle saisie sur la même période remplace la mesure précédente.</DialogDescription>
        {error&&<p className="error" role="alert">{error}</p>}
        <form onSubmit={event=>{event.preventDefault();void save();}}>
          <fieldset disabled={busy}>
            {values.map(entry=>{
              const widget=indicators.find(w=>w.id===entry.id);
              return <section key={entry.id}>
                <h3>{entry.title}</h3>
                {widget?.indicator?.format==='status'?<label>Statut<select value={entry.value}
                  onChange={event=>update(entry.id,{value:event.target.value})}>
                  <option value="">Choisir un statut</option>
                  {indicatorStatusOptions(widget).map(status=><option key={status.value} value={status.value}>{status.label}</option>)}
                </select></label>:<label>Valeur<input inputMode="decimal" maxLength={120} value={entry.value}
                  onChange={event=>update(entry.id,{value:event.target.value})}/></label>}
                <label>Date de mesure<input type="date" value={entry.date} onInput={event=>update(entry.id,{date:event.currentTarget.value})}/></label>
                <label>Commentaire<input maxLength={4000} value={entry.text} onChange={event=>update(entry.id,{text:event.target.value})}/></label>
              </section>;
            })}
          </fieldset>
          <button className="primary" type="submit" disabled={busy||!changed.length}>{busy?'Enregistrement…':'Enregistrer les valeurs'}</button>
        </form>
      </DialogContent>
    </Dialog>
    <ConfirmDialog open={confirmClose} onCancel={()=>setConfirmClose(false)} onConfirm={()=>{setConfirmClose(false);setOpen(false);}}/>
  </>;
}
