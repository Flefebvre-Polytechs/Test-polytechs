export const widgetLabels={risks:'Répartition des risques',priorities:'Risques prioritaires',actions:'Suivi des actions',program:'PAPRIPACT annuel',team:'Métiers de l’unité',note:'Point d’équipe',indicator:'Indicateur personnalisé',links:'Liens et documents',checklist:'Liste de contrôle',table:'Tableau libre',chart:'Graphique',heading:'Titre de section',embed:'Contenu intégré (iframe)'} as const;
export const indicatorFrequencies={day:'Quotidienne',week:'Hebdomadaire',month:'Mensuelle',year:'Annuelle'} as const;
export type IndicatorFrequency=keyof typeof indicatorFrequencies;
export const indicatorOperations={sum:'Somme',count:'Décompte',min:'Minimum',max:'Maximum',average:'Moyenne'} as const;
export type IndicatorOperation=keyof typeof indicatorOperations;
export const indicatorModels={
 combine:'Consolidation',resample:'Consolidation temporelle',calendar:'Tendance calendaire',rolling:'Tendance glissante',
} as const;
export type IndicatorModel=keyof typeof indicatorModels;
export const indicatorWindows={week:'Semaine',month:'Mois',quarter:'Trimestre',year:'Année'} as const;
export type IndicatorWindow=keyof typeof indicatorWindows;
export const indicatorCategories=['Sécurité','Environnement','Production','Qualité','Ressources humaines','Maintenance','R&D','Autre'] as const;
export type IndicatorCategory=typeof indicatorCategories[number];
export type IndicatorCalculation={
 model:IndicatorModel;operation:IndicatorOperation;sources:string[];window?:IndicatorWindow;days?:number;
};
export type IndicatorDefinition={
 format:'series'|'days'|'status';frequency:IndicatorFrequency;category:IndicatorCategory;description:string;
 statuses?:'two'|'three';startDate?:string;calculation?:IndicatorCalculation;
};
export type Measurement={date:string;value:string;text:string};
export type Widget={indicator?:IndicatorDefinition;targetDirection?:'at-least'|'at-most';measurements?:Measurement[];id:string;type:keyof typeof widgetLabels;wide:boolean;title:string;text:string;value:string;target:string;unit:string;date:string;chartType?:'bar'|'pie'|'donut'|'line';span?:number;minHeight?:number;background?:string;accent?:string;align?:'left'|'center'|'right';fontSize?:number;hideTitle?:boolean;embedUrl?:string;limit?:number;items?:{label:string;url?:string;done?:boolean}[];rows?:string[][]};
export type Board={title:string;widgets:Widget[];columns?:number;background?:string;gap?:number};
export function newWidget(type:Widget['type'],id=crypto.randomUUID()):Widget{return {id,type,wide:type==='actions'||type==='embed',title:widgetLabels[type],text:'',value:'',target:'',unit:'',date:'',items:[],rows:[],...(type==='embed'?{embedUrl:'',minHeight:480}:{})}}
export function defaultBoard():Board{return {title:'Pilotage de l’unité',widgets:['risks','priorities','actions','program','note','team'].map((t,i)=>newWidget(t as Widget['type'],'default-'+i))}}
export function boardError(b:unknown):string{
 const v=b as Board;
 if(!v||typeof v.title!=='string'||!v.title.trim()||v.title.length>100||!Array.isArray(v.widgets)||v.widgets.length>60)
  return 'Titre requis (100 caractères maximum), 60 blocs maximum.';
 const boardVisual=visualError(v,true);
 if(boardVisual)return boardVisual;
 const ids=new Set<string>();
 for(const w of v.widgets){
  if(!w||typeof w.id!=='string'||!/^[a-zA-Z0-9-]{1,60}$/.test(w.id)||ids.has(w.id)||!Object.hasOwn(widgetLabels,w.type)||typeof w.wide!=='boolean')
   return 'Bloc invalide ou dupliqué.';
  ids.add(w.id);
  if(w.embedUrl!==undefined&&(typeof w.embedUrl!=='string'||w.embedUrl.length>2000))
   return 'Lien d’intégration invalide (2 000 caractères maximum).';
  if(w.type==='embed'&&!safeEmbedUrl(w.embedUrl||''))
   return 'Contenu intégré : renseignez un lien HTTPS d’un service autorisé.';
  if(w.measurements!==undefined&&(!Array.isArray(w.measurements)||w.measurements.length>10000||
   w.measurements.some(m=>!m||!validMeasurement(m))||new Set(w.measurements.map(m=>m.date)).size!==w.measurements.length))
   return 'Historique de mesures invalide.';
  if(w.targetDirection!==undefined&&!['at-least','at-most'].includes(w.targetDirection))
   return 'Sens de l’objectif invalide.';
  const widgetVisual=visualError(w);
  if(widgetVisual)return widgetVisual;
  if(w.items!==undefined&&(!Array.isArray(w.items)||w.items.length>50||w.items.some(i=>!i||typeof i.label!=='string'||!i.label.trim()||
   i.label.length>300||(i.url!==undefined&&(typeof i.url!=='string'||i.url.length>2000||!safeLink(i.url)))||
   (i.done!==undefined&&typeof i.done!=='boolean'))))
   return 'Liste invalide : 50 éléments maximum, liens HTTP(S) uniquement.';
  if(w.rows!==undefined&&(!Array.isArray(w.rows)||w.rows.length>51||w.rows.some(r=>!Array.isArray(r)||r.length>8||r.some(c=>typeof c!=='string'||c.length>300))))
   return 'Tableau invalide : 50 lignes de données et 8 colonnes maximum.';
  if(w.type==='chart'&&w.rows?.some(r=>r.length!==2||!r[0].trim()||!r[1]?.trim()||!Number.isFinite(Number(r[1].replace(',','.')))))
   return 'Chaque barre nécessite un libellé et une valeur numérique.';
  for(const key of ['title','text','value','target','unit','date'] as const){
   if(typeof w[key]!=='string'||w[key].length>(key==='text'?4000:120))return 'Contenu trop long ou invalide.';
  }
  if(!w.title.trim())return 'Chaque bloc doit avoir un titre.';
  if(w.date&&!validDashboardDate(w.date))return 'Date invalide.';
  const issue=indicatorDefinitionError(w);
  if(issue)return issue;
 }
 return indicatorSourcesError(v.widgets);
}
export function parisToday(){return new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())}
export function actionSummary(actions:any[],today:string,year:number){const open=actions.filter(a=>a.status!=='Clôturée'),annual=actions.filter(a=>Number(a.programYear||a.due?.slice(0,4)||a.registered?.slice(0,4)||year)===year);return {open:open.length,late:open.filter(a=>a.due&&a.due<today).length,undated:open.filter(a=>!a.due).length,verify:open.filter(a=>a.status==='À vérifier').length,total:annual.length,closed:annual.filter(a=>a.status==='Clôturée').length}}

export function safeLink(value:string){try{const u=new URL(value);return ['https:','http:'].includes(u.protocol)&&!u.username&&!u.password}catch{return false}}
export function visualError(v:any,board=false):string{const ranges=board?{columns:[1,6],gap:[8,40]}:{span:[1,6],minHeight:[80,1000],fontSize:[14,32],limit:[1,50]};for(const [k,[min,max]] of Object.entries(ranges))if(v[k]!==undefined&&(!Number.isInteger(v[k])||v[k]<min||v[k]>max))return 'Dimension ou nombre d’éléments invalide.';for(const k of board?['background']:['background','accent'])if(v[k]!==undefined&&(typeof v[k]!=='string'||!/^#[0-9a-f]{6}$/i.test(v[k])))return 'Couleur invalide.';if(!board&&v.chartType!==undefined&&!['bar','pie','donut','line'].includes(v.chartType))return 'Type de graphique invalide.';if(v.align!==undefined&&!['left','center','right'].includes(v.align))return 'Alignement invalide.';if(v.hideTitle!==undefined&&typeof v.hideTitle!=='boolean')return 'Affichage du titre invalide.';return ''}
export function readableInk(hex:string){if(!/^#[0-9a-f]{6}$/i.test(hex))return '#17314f';const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4);return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722>.179?'#111827':'#ffffff'}
export function duplicateWidget(w:Widget):Widget{return {...structuredClone(w),id:crypto.randomUUID(),title:(w.title+' · copie').slice(0,120)}}
export function reorderWidgets(widgets:Widget[],source:string,target:string){const from=widgets.findIndex(w=>w.id===source),to=widgets.findIndex(w=>w.id===target);if(from<0||to<0||from===to)return widgets;const result=[...widgets], [item]=result.splice(from,1);result.splice(to,0,item);return result}

// Shared by the editor, renderer and API validation; exact hosts prevent suffix spoofing.
export const embedProviders=['Power BI','Microsoft Forms','SharePoint','Sway','YouTube','Vimeo','Google Calendar','Looker Studio'] as const;
export function safeEmbedUrl(value:string){try{if(!value||value.length>2000||/[<>"'\\]/.test(value))return false;const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password||u.port)return false;const hosts=['app.powerbi.com','forms.office.com','forms.cloud.microsoft','sway.office.com','sway.cloud.microsoft','www.youtube.com','www.youtube-nocookie.com','player.vimeo.com','calendar.google.com','lookerstudio.google.com'];return hosts.includes(u.hostname)||/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.sharepoint\.com$/.test(u.hostname)}catch{return false}}

export function normalizeEmbedUrl(value:string){
  let url=value.trim();
  if(/^<iframe\b/i.test(url)){const src=url.match(/\ssrc\s*=\s*(?:"([^"]*)"|'([^']*)')/i);if(!src)return '';url=src[1]??src[2]??''}
  else url=url.split(/["'<>]/,1)[0];
  return url.replace(/&amp;|&#0*38;|&#x0*26;/gi,'&').replace(/\\&/g,'&').trim();
}

function validDashboardDate(date:unknown):date is string{
 return typeof date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(date)&&
  !Number.isNaN(Date.parse(date))&&new Date(date).toISOString().slice(0,10)===date;
}

export function validMeasurement(m:Measurement){
 return validDashboardDate(m.date)&&typeof m.value==='string'&&m.value.trim()!==''&&m.value.length<=120&&
  Number.isFinite(Number(m.value.replace(',','.')))&&typeof m.text==='string'&&m.text.length<=4000;
}

export function isManualIndicator(w:Widget){
 return w.type==='indicator'&&w.indicator?.format!=='days'&&!w.indicator?.calculation;
}

export const indicatorFrequency=(w:Widget):IndicatorFrequency=>w.indicator?.frequency||'day';

export function indicatorStatusOptions(w:Widget){
 const good={value:'1',label:'Conforme',tone:'good'};
 const warning={value:'2',label:'À surveiller',tone:'warning'};
 const bad={value:'0',label:'Action requise',tone:'bad'};
 return w.indicator?.statuses==='three'?[good,warning,bad]:[good,bad];
}

export function validIndicatorMeasurement(w:Widget,m:Measurement){
 return isManualIndicator(w)&&validMeasurement(m)&&
  (w.indicator?.format!=='status'||indicatorStatusOptions(w).some(status=>status.value===m.value));
}

export function indicatorMeasurements(w:Widget):Measurement[]{
 const rows=[...(w.measurements||[])];
 const legacy={date:w.date,value:w.value,text:w.text};
 if(validIndicatorMeasurement(w,legacy)){
  legacy.date=indicatorPeriodStart(legacy.date,indicatorFrequency(w));
  if(!rows.some(m=>m.date===legacy.date))rows.push(legacy);
 }
 return rows.sort((a,b)=>a.date.localeCompare(b.date));
}

export function recordMeasurement(w:Widget,m:Measurement){
 const date=indicatorPeriodStart(m.date,indicatorFrequency(w));
 const rows=indicatorMeasurements(w).filter(r=>r.date!==date);
 rows.push({date,value:m.value,text:m.text});
 w.measurements=rows.sort((a,b)=>a.date.localeCompare(b.date));
 const latest=w.measurements.at(-1)!;
 w.value=latest.value;
 w.date=latest.date;
 w.text=latest.text;
}

export function monthsBefore(today:string,months:number){
 const end=new Date(today+'T12:00:00Z'),start=new Date(end);
 start.setUTCDate(1);
 start.setUTCMonth(start.getUTCMonth()-months);
 const last=new Date(Date.UTC(start.getUTCFullYear(),start.getUTCMonth()+1,0)).getUTCDate();
 start.setUTCDate(Math.min(end.getUTCDate(),last));
 return start.toISOString().slice(0,10);
}
export function periodMeasurements(w:Widget,months:number,today=parisToday(),series=indicatorMeasurements(w)){
 const from=monthsBefore(today,months);
 return series.filter(m=>m.date>=from&&m.date<=today);
}

export function numericTarget(value:string){const trimmed=value.trim();if(!trimmed)return undefined;const n=Number(trimmed.replace(',','.'));return Number.isFinite(n)?n:undefined}
export function targetReached(value:number,target:number,direction:Widget['targetDirection']='at-least'){return direction==='at-most'?value<=target:value>=target}

const dayMs=86_400_000;
const periodOrder:IndicatorFrequency[]=['day','week','month','year'];

export function coarserIndicatorPeriods(frequency:IndicatorFrequency){
 return periodOrder.slice(periodOrder.indexOf(frequency)+1);
}

export function indicatorPeriodStart(date:string,period:IndicatorFrequency|IndicatorWindow):string{
 if(period==='day')return date;
 if(period==='month')return date.slice(0,7)+'-01';
 if(period==='year')return date.slice(0,4)+'-01-01';
 const time=new Date(date+'T00:00:00Z');
 if(period==='quarter')time.setUTCMonth(Math.floor(time.getUTCMonth()/3)*3,1);
 else time.setUTCDate(time.getUTCDate()-(time.getUTCDay()+6)%7);
 return time.toISOString().slice(0,10);
}

export function indicatorDaysSince(date:string,today=parisToday()){
 return Math.max(0,Math.round((Date.parse(today)-Date.parse(date))/dayMs));
}

export function isIndicatorSeries(w:Widget){
 return w.type==='indicator'&&(!w.indicator||w.indicator.format==='series');
}

function indicatorDefinitionError(w:Widget):string{
 const config=w.indicator;
 if(config===undefined)return '';
 if(w.type!=='indicator'||!config||!['series','days','status'].includes(config.format)||
  typeof config.frequency!=='string'||!Object.hasOwn(indicatorFrequencies,config.frequency)||!indicatorCategories.includes(config.category)||
  typeof config.description!=='string'||config.description.length>1000)
  return 'Vérifiez le format, la fréquence et la catégorie de l’indicateur.';
 if(config.format==='days'&&(config.frequency!=='day'||!validDashboardDate(config.startDate)))
  return 'Renseignez une date de départ valide.';
 if(config.format==='status'&&!['two','three'].includes(config.statuses||''))
  return 'Choisissez un format de statut.';
 if(config.format==='series'&&w.target.trim()&&numericTarget(w.target)===undefined)
  return 'L’objectif doit être une valeur numérique.';
 const calculation=config.calculation;
 if(calculation!==undefined){
  if(config.format!=='series'||!calculation||typeof calculation.model!=='string'||!Object.hasOwn(indicatorModels,calculation.model)||
   typeof calculation.operation!=='string'||!Object.hasOwn(indicatorOperations,calculation.operation)||!Array.isArray(calculation.sources)||
   calculation.sources.length>60||calculation.sources.some(id=>typeof id!=='string')||
   new Set(calculation.sources).size!==calculation.sources.length||
   (calculation.model==='combine'?calculation.sources.length<2:calculation.sources.length!==1))
   return 'Vérifiez le calcul et ses indicateurs sources.';
  if(calculation.model==='calendar'&&(typeof calculation.window!=='string'||!Object.hasOwn(indicatorWindows,calculation.window)))
   return 'Choisissez la période calendaire.';
  if(calculation.model==='rolling'&&(!Number.isInteger(calculation.days)||calculation.days!<1||calculation.days!>366))
   return 'La fenêtre glissante doit contenir entre 1 et 366 jours.';
 }
 if(!isManualIndicator(w)&&(w.value||w.date||w.measurements?.length))
  return 'Les valeurs automatiques sont calculées à partir de leur configuration.';
 if(w.measurements?.some(measurement=>!validIndicatorMeasurement(w,measurement)||
  measurement.date!==indicatorPeriodStart(measurement.date,config.frequency)))
  return 'L’historique doit correspondre au format et à la fréquence choisis.';
 return '';
}

function indicatorSourcesError(widgets:Widget[]):string{
 const byId=new Map(widgets.map(w=>[w.id,w]));
 const checked=new Set<string>();
 const checking=new Set<string>();
 function visit(w:Widget):string{
  if(checking.has(w.id))return 'Un indicateur ne peut pas dépendre de lui-même, même indirectement.';
  const calculation=w.indicator?.calculation;
  if(!calculation||checked.has(w.id))return '';
  checking.add(w.id);
  const sources:Widget[]=[];
  for(const id of calculation.sources){
   const source=byId.get(id);
   if(!source||!isIndicatorSeries(source))return 'Choisissez les séries sources de « '+w.title+' » dans ce tableau.';
   const issue=visit(source);
   if(issue)return issue;
   sources.push(source);
  }
  const inputFrequency=indicatorFrequency(sources[0]);
  const frequency=indicatorFrequency(w);
  if(calculation.model==='resample'?!coarserIndicatorPeriods(inputFrequency).includes(frequency):
   sources.some(source=>indicatorFrequency(source)!==frequency))
   return 'Les fréquences des sources sont incompatibles avec « '+w.title+' ».';
  const unit=sources[0].unit;
  if(calculation.operation!=='count'&&(sources.some(source=>source.unit.trim()!==unit.trim())||w.unit.trim()!==unit.trim()))
   return 'Utilisez des séries de même unité pour « '+w.title+' ».';
  if(calculation.operation==='count'&&w.unit!=='mesures')
   return 'Le décompte est exprimé en mesures.';
  checking.delete(w.id);
  checked.add(w.id);
  return '';
 }
 for(const widget of widgets){
  const issue=visit(widget);
  if(issue)return issue;
 }
 return '';
}

function aggregateIndicator(values:number[],operation:IndicatorOperation):number{
 switch(operation){
  case 'count':return values.length;
  case 'min':return values.reduce((min,value)=>Math.min(min,value),Infinity);
  case 'max':return values.reduce((max,value)=>Math.max(max,value),-Infinity);
  case 'sum':return values.reduce((sum,value)=>sum+value,0);
  case 'average':return values.reduce((sum,value)=>sum+value/values.length,0);
 }
}

export function dashboardIndicatorSeries(widgets:Widget[]){
 const byId=new Map(widgets.map(w=>[w.id,w]));
 const cache=new Map<string,Measurement[]>();
 const active=new Set<string>();
 function resolve(w:Widget):Measurement[]{
  const cached=cache.get(w.id);
  if(cached)return cached;
  if(active.has(w.id))return [];
  const rule=w.indicator?.calculation;
  if(!rule){
   const rows=indicatorMeasurements(w);
   cache.set(w.id,rows);
   return rows;
  }
  active.add(w.id);
  const sources=rule.sources.map(id=>byId.get(id)).filter((source):source is Widget=>!!source);
  const series=sources.map(resolve);
  const calculated:Measurement[]=[];
  const operation=rule.operation;
  function append(date:string,values:number[]){
   const value=aggregateIndicator(values,operation);
   if(Number.isFinite(value))calculated.push({date,value:String(value),text:''});
  }
  if(sources.length===rule.sources.length&&series.length){
   if(rule.model==='combine'||rule.model==='resample'){
    const groups=new Map<string,number[]>();
    for(const rows of series){
     for(const row of rows){
      const date=indicatorPeriodStart(row.date,indicatorFrequency(w));
      const values=groups.get(date);
      const value=Number(row.value.replace(',','.'));
      if(values)values.push(value);
      else groups.set(date,[value]);
     }
    }
    for(const [date,values] of groups){
     if(rule.model==='resample'||rule.operation==='count'||values.length===sources.length)append(date,values);
    }
   }else{
    const rows=series[0];
    const numbers=rows.map(row=>Number(row.value.replace(',','.')));
    let first=0;
    for(const [index,row] of rows.entries()){
     const from=rule.model==='calendar'
      ?indicatorPeriodStart(row.date,rule.window!)
      :new Date(Date.parse(row.date)-(rule.days!-1)*dayMs).toISOString().slice(0,10);
     while(rows[first].date<from)first++;
     append(row.date,numbers.slice(first,index+1));
    }
   }
  }
  active.delete(w.id);
  calculated.sort((a,b)=>a.date.localeCompare(b.date));
  cache.set(w.id,calculated);
  return calculated;
 }
 for(const widget of widgets)if(isIndicatorSeries(widget))resolve(widget);
 return cache;
}
