'use client';

import {useState,type FormEvent,type ReactNode} from 'react';
import {Calculator,CalendarClock,ChartNoAxesCombined,Check,ClipboardList,ExternalLink,
  History,Layers3,PencilLine,Timer,TrendingUp,X} from 'lucide-react';
import {Dialog,DialogClose,DialogContent,DialogDescription,DialogTitle} from '@/components/ui/dialog';
import {
  coarserIndicatorPeriods,indicatorCategories,indicatorFrequencies,indicatorFrequency,indicatorModels,
  indicatorOperations,indicatorWindows,isIndicatorSeries,newWidget,normalizeEmbedUrl,numericTarget,parisToday,
  type IndicatorCalculation,type IndicatorCategory,type IndicatorDefinition,type IndicatorFrequency,
  type IndicatorModel,type IndicatorOperation,type IndicatorWindow,type Widget,
} from '@/lib/unit-dashboard';
import './indicator-builder.css';

type Mode='manual'|'calculated';
type Format=IndicatorDefinition['format']|'embed';
type Props={
  teamName:string;boardTitle:string;widgets:Widget[];editing?:Widget;
  onClose:()=>void;onCommit:(widget:Widget)=>Promise<void>;
};

const formats=[
  {id:'series',label:'Série chronologique',description:'Des valeurs datées sur une courbe ou en barres.',icon:ChartNoAxesCombined},
  {id:'days',label:'Compteur de jours',description:'Le nombre de jours écoulés depuis une date de départ.',icon:Timer},
  {id:'status',label:'Indicateur de statut',description:'Deux ou trois états pour suivre une situation.',icon:ClipboardList},
  {id:'embed',label:'Contenu intégré',description:'Un visuel provenant d’un service autorisé, par exemple Power BI.',icon:ExternalLink},
] as const;
const models=[
  {id:'combine',description:'Combinez plusieurs séries de même fréquence.',icon:Layers3},
  {id:'resample',description:'Regroupez les mesures d’une série sur des périodes plus longues.',icon:CalendarClock},
  {id:'calendar',description:'Suivez le cumul ou la moyenne au sein d’une période calendaire.',icon:TrendingUp},
  {id:'rolling',description:'Calculez la tendance sur les derniers jours à chaque mesure.',icon:History},
] as const;

function Choice({group,value,label,description,icon,checked,onChoose}:{
  group:string;value:string;label:string;description:string;icon:ReactNode;checked:boolean;onChoose:()=>void;
}){
  return <label className="indicator-choice">
    <input type="radio" name={group} value={value} checked={checked} onChange={onChoose}/>
    <span className="indicator-choice-icon" aria-hidden="true">{icon}</span>
    <span className="indicator-choice-copy"><strong>{label}</strong><small>{description}</small></span>
    {checked&&<Check className="indicator-choice-check" size={17} aria-hidden="true"/>}
  </label>;
}

export function IndicatorBuilder({teamName,boardTitle,widgets,editing,onClose,onCommit}:Props){
  const existing=editing?.indicator;
  const previous=existing?.calculation;
  const [step,setStep]=useState(editing?2:0);
  const [mode,setMode]=useState<Mode|''>(editing?(previous?'calculated':'manual'):'');
  const [format,setFormat]=useState<Format|''>(existing?.format??'');
  const [model,setModel]=useState<IndicatorModel|''>(previous?.model??'');
  const [frequency,setFrequency]=useState<IndicatorFrequency>(existing?.frequency??'day');
  const [title,setTitle]=useState(editing?.title??'');
  const [description,setDescription]=useState(existing?.description??'');
  const [category,setCategory]=useState<IndicatorCategory|''>(existing?.category??'');
  const [unit,setUnit]=useState(editing?.unit??'');
  const [target,setTarget]=useState(editing?.target??'');
  const [direction,setDirection]=useState<NonNullable<Widget['targetDirection']>>(editing?.targetDirection??'at-least');
  const [chart,setChart]=useState<'line'|'bar'>(editing?.chartType==='bar'?'bar':'line');
  const [startDate,setStartDate]=useState(existing?.startDate??parisToday());
  const [statuses,setStatuses]=useState<NonNullable<IndicatorDefinition['statuses']>>(existing?.statuses??'three');
  const [operation,setOperation]=useState<IndicatorOperation>(previous?.operation??'sum');
  const [sourceIds,setSourceIds]=useState<string[]>(previous?.sources??[]);
  const [window,setWindow]=useState<IndicatorWindow>(previous?.window??'month');
  const [days,setDays]=useState(String(previous?.days??30));
  const [embedUrl,setEmbedUrl]=useState('');
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState('');

  const calculated=mode==='calculated';
  const displayFormat=calculated?'series':format;
  const sourceWidgets=widgets.filter(w=>w.id!==editing?.id&&isIndicatorSeries(w)&&
    (model!=='resample'||coarserIndicatorPeriods(indicatorFrequency(w)).length>0));
  const source=sourceWidgets.find(w=>w.id===sourceIds[0]);
  const sourceFrequency=source?indicatorFrequency(source):'day';
  const lowerFrequencies=coarserIndicatorPeriods(sourceFrequency);
  const effectiveFrequency=calculated
    ?model==='resample'&&lowerFrequencies.length
      ?lowerFrequencies.includes(frequency)?frequency:lowerFrequencies[0]
      :sourceFrequency
    :format==='days'?'day':frequency;
  const effectiveUnit=calculated?(operation==='count'?'mesures':source?.unit||''):unit.trim();
  const frequencyLocked=!!(editing?.date||editing?.measurements?.length);
  const stepNames=['Données',calculated?'Calcul':'Format','Paramètres'];
  const ready=step===0?!!mode:step===1?calculated?!!model:!!format:true;

  function chooseMode(value:Mode){
    if(mode===value)return;
    setMode(value);
    setFormat('');
    setModel('');
    setSourceIds([]);
  }
  function chooseModel(value:IndicatorModel){
    if(model!==value)setSourceIds([]);
    setModel(value);
  }
  function chooseSource(id:string){
    setSourceIds(current=>model!=='combine'?[id]:current.includes(id)?current.filter(value=>value!==id):[...current,id]);
  }
  function back(){
    setError('');
    setStep(value=>value-1);
  }
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(saving||!ready)return;
    setError('');
    if(step<2){setStep(step+1);return;}
    if(!title.trim()){setError('Renseignez le nom de l’indicateur.');return;}

    const base=editing??newWidget(displayFormat==='embed'?'embed':'indicator');
    const name=title.trim();
    if(displayFormat==='embed'){
      setSaving(true);
      try{await onCommit({...base,title:name,text:description.trim(),embedUrl:normalizeEmbedUrl(embedUrl)});}
      catch(reason){setError((reason as Error).message);}
      finally{setSaving(false);}
      return;
    }
    if(!displayFormat||!category){setError('Choisissez une catégorie.');return;}
    const definition:IndicatorDefinition={
      format:displayFormat,frequency:effectiveFrequency,category,description:description.trim(),
    };
    if(displayFormat==='days')definition.startDate=startDate;
    if(displayFormat==='status')definition.statuses=statuses;
    if(calculated&&model){
      const calculation:IndicatorCalculation={model,operation,sources:sourceIds};
      if(model==='calendar')calculation.window=window;
      if(model==='rolling')calculation.days=Number(days);
      definition.calculation=calculation;
    }
    if(displayFormat==='series'&&target.trim()&&numericTarget(target)===undefined){
      setError('Saisissez un objectif numérique.');
      return;
    }
    const next:Widget={
      ...base,title:name,indicator:definition,
      unit:displayFormat==='series'?effectiveUnit:'',
      target:displayFormat==='series'?target.trim():'',
      targetDirection:direction,chartType:chart,
    };
    setSaving(true);
    try{await onCommit(next);}
    catch(reason){setError((reason as Error).message);}
    finally{setSaving(false);}
  }

  return <Dialog open onOpenChange={open=>{if(!open&&!saving)onClose();}}>
    <DialogContent className="indicator-builder-dialog" showCloseButton={false}>
      <div className="indicator-builder-header">
        <DialogTitle>{editing?'Configurer l’indicateur':'Créer un indicateur'}</DialogTitle>
        <DialogDescription>{teamName} · {boardTitle}</DialogDescription>
        <DialogClose className="indicator-builder-close" aria-label="Fermer" disabled={saving}><X size={20}/></DialogClose>
      </div>
      {!editing&&<ol className="indicator-builder-steps" aria-label="Étapes de création">
        {stepNames.map((name,index)=><li key={name} aria-current={index===step?'step':undefined} data-completed={index<step}>{name}</li>)}
      </ol>}
      <form className="indicator-builder-form" onSubmit={submit}>
        <div className="indicator-builder-content">
          {step===0&&<fieldset>
            <legend>Comment l’indicateur est-il alimenté ?</legend>
            <div className="indicator-choice-grid">
              <Choice group="indicator-mode" value="manual" label="Saisie manuelle"
                description="L’équipe renseigne les valeurs du suivi." icon={<PencilLine/>} checked={mode==='manual'} onChoose={()=>chooseMode('manual')}/>
              <Choice group="indicator-mode" value="calculated" label="Calcul automatique"
                description="Polytechs Connect calcule les valeurs à partir de séries du tableau." icon={<Calculator/>}
                checked={mode==='calculated'} onChoose={()=>chooseMode('calculated')}/>
            </div>
          </fieldset>}
          {step===1&&<fieldset>
            <legend>{calculated?'Modèle de calcul':'Format de l’indicateur'}</legend>
            <div className="indicator-choice-grid">
              {calculated?models.map(item=><Choice key={item.id} group="indicator-model" value={item.id}
                label={indicatorModels[item.id]} description={item.description} icon={<item.icon/>}
                checked={model===item.id} onChoose={()=>chooseModel(item.id)}/>):
                formats.map(item=><Choice key={item.id} group="indicator-format" value={item.id}
                  label={item.label} description={item.description} icon={<item.icon/>}
                  checked={format===item.id} onChoose={()=>setFormat(item.id)}/>)}
            </div>
          </fieldset>}
          {step===2&&<fieldset disabled={saving} className="indicator-builder-fields">
            <legend>{calculated&&model?indicatorModels[model]:'Paramètres de l’indicateur'}</legend>
            <div className="indicator-builder-grid">
              <label>Nom<input required maxLength={120} value={title} onChange={e=>setTitle(e.target.value)}
                placeholder="Ex. Volume de production"/></label>
              {displayFormat!=='embed'&&<label>Catégorie<select required value={category}
                onChange={e=>setCategory(e.target.value as IndicatorCategory)}>
                <option value="">Choisir une catégorie</option>{indicatorCategories.map(item=><option key={item}>{item}</option>)}
              </select></label>}
            </div>
            {displayFormat==='embed'?<label>Lien d’intégration<input required maxLength={2000}
              placeholder="Lien HTTPS ou code iframe" value={embedUrl} onChange={e=>setEmbedUrl(e.target.value)}/></label>:null}
            {calculated&&<fieldset className="indicator-builder-sources">
              <legend>{model==='combine'?'Indicateurs sources':'Indicateur source'}</legend>
              {model==='combine'&&<p>Sélectionnez au moins deux séries de même fréquence.</p>}
              {sourceWidgets.length?<div className="indicator-source-list">
                {sourceWidgets.map(w=><label key={w.id} className="indicator-source">
                  <input type={model==='combine'?'checkbox':'radio'} name="indicator-source" checked={sourceIds.includes(w.id)}
                    onChange={()=>chooseSource(w.id)}/>
                  <span><strong>{w.title}</strong><small>{indicatorFrequencies[indicatorFrequency(w)]}{w.unit?' · '+w.unit:''}</small></span>
                </label>)}
              </div>:<p>Ajoutez d’abord une série chronologique à ce tableau.</p>}
            </fieldset>}
            <div className="indicator-builder-grid">
              {calculated&&<label>Opération<select value={operation} onChange={e=>setOperation(e.target.value as IndicatorOperation)}>
                {Object.entries(indicatorOperations).map(([id,label])=><option key={id} value={id}>{label}</option>)}
              </select></label>}
              {calculated&&model==='calendar'&&<label>Période de suivi<select value={window} onChange={e=>setWindow(e.target.value as IndicatorWindow)}>
                {Object.entries(indicatorWindows).map(([id,label])=><option key={id} value={id}>{label}</option>)}
              </select></label>}
              {calculated&&model==='rolling'&&<label>Fenêtre glissante en jours<input type="number" min={1} max={366}
                step={1} required value={days} onChange={e=>setDays(e.target.value)}/></label>}
              {calculated&&model==='resample'&&<label>Fréquence calculée<select value={effectiveFrequency}
                onChange={e=>setFrequency(e.target.value as IndicatorFrequency)}>
                {lowerFrequencies.map(value=><option key={value} value={value}>{indicatorFrequencies[value]}</option>)}
              </select></label>}
              {!calculated&&(displayFormat==='series'||displayFormat==='status')&&<label>Fréquence<select
                value={frequency} disabled={frequencyLocked} onChange={e=>setFrequency(e.target.value as IndicatorFrequency)}>
                {Object.entries(indicatorFrequencies).map(([id,label])=><option key={id} value={id}>{label}</option>)}
              </select></label>}
              {displayFormat==='days'&&<label>Date de départ<input required type="date" value={startDate}
                onInput={e=>setStartDate(e.currentTarget.value)}/></label>}
              {displayFormat==='status'&&<label>Format des statuts<select
                value={statuses} disabled={frequencyLocked} onChange={e=>setStatuses(e.target.value as typeof statuses)}>
                <option value="two">Conforme / Action requise</option><option value="three">Conforme / À surveiller / Action requise</option>
              </select></label>}
              {displayFormat==='series'&&<label>Représentation<select value={chart} onChange={e=>setChart(e.target.value as typeof chart)}>
                <option value="line">Courbe</option><option value="bar">Barres</option>
              </select></label>}
              {displayFormat==='series'&&<label>Unité<input value={calculated?effectiveUnit:unit} readOnly={calculated}
                onChange={e=>setUnit(e.target.value)} maxLength={120} placeholder="Ex. tonnes, %, kWh"/></label>}
              {displayFormat==='series'&&<label>Objectif facultatif<input inputMode="decimal" value={target} maxLength={120}
                onChange={e=>setTarget(e.target.value)}/></label>}
              {displayFormat==='series'&&target.trim()&&<label>Sens de l’objectif<select value={direction}
                onChange={e=>setDirection(e.target.value as typeof direction)}>
                <option value="at-least">Minimum à atteindre (≥)</option><option value="at-most">Maximum à ne pas dépasser (≤)</option>
              </select></label>}
            </div>
            <label>Description facultative<textarea rows={2} maxLength={1000} value={description}
              onChange={e=>setDescription(e.target.value)} placeholder="Précisez ce qui est suivi."/></label>
            {calculated&&model==='combine'&&<p className="indicator-builder-note">
              {operation==='count'?'Le décompte suit les mesures disponibles par période.':
                'Le calcul s’affiche quand toutes les sources sont renseignées pour la période.'}
            </p>}
          </fieldset>}
          {error&&<p role="alert" className="indicator-builder-error">{error}</p>}
        </div>
        <div className="indicator-builder-actions">
          <button type="button" className="outline" disabled={saving} onClick={step>0&&!editing?back:onClose}>
            {step>0&&!editing?'Retour':'Annuler'}
          </button>
          <button type="submit" className="primary" disabled={!ready||saving}>
            {saving?'Enregistrement…':step<2?'Continuer':editing?'Enregistrer':'Créer l’indicateur'}
          </button>
        </div>
      </form>
    </DialogContent>
  </Dialog>;
}
