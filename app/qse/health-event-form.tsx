'use client';

import {PersonAssignment} from '@/components/person-assignment';
import {healthEventKind,healthEventTypes} from '@/lib/health-events';
import type {HealthTicketFollowup} from '@/lib/health-ticket-followup';
import {healthEventsWithoutDeclarationFields,healthObservationTypes} from '@/lib/modules';
import {flows,type QRecord} from '@/lib/workflows';

type FormProps={record:QRecord;disabled:boolean;onChange:(record:QRecord)=>void};
const externalFields=['employeeNoticeAt','declarant','externalDeclaredAt','externalReference'];
const injuryFields=['injurySite','injuryNature','daysOff'];
const contextFields=['person','service','workActivity',...injuryFields];
const fields=new Map(flows[healthEventKind].fields.map(field=>[field.key,field]));

function HealthField({record,fieldId,textArea=false,onChange}:{
 record:QRecord;fieldId:string;textArea?:boolean;onChange:FormProps['onChange'];
}){
 const field=fields.get(fieldId)!;
 const required=flows[healthEventKind].required.includes(fieldId);
 const value=record.details[fieldId]||'';
 const update=(text:string)=>onChange({...record,details:{...record.details,[fieldId]:text}});
 return <label className={textArea?'health-field-wide':undefined}>
  {field.label}{required?' *':''}
  {textArea?<textarea rows={fieldId==='circumstances'?3:2} required={required} maxLength={5000} value={value} onChange={e=>update(e.target.value)}/>
   :<input type={field.type||'text'} min={field.type==='number'?0:undefined} step={field.type==='number'?'any':undefined}
    required={required} maxLength={5000} value={value} onChange={e=>update(e.target.value)}/>}
 </label>;
}

export function HealthEventDeclaration({record,disabled,onChange}:FormProps){
 const visibleContext=contextFields.filter(key=>!healthObservationTypes.includes(record.details.eventType)||
  !injuryFields.includes(key)||!!record.details[key]);
 return <fieldset disabled={disabled} className="edit-fields health-form-fields">
  <section className="health-form-card" aria-labelledby="health-facts-title">
   <h3 id="health-facts-title">Les faits</h3>
   <div className="health-form-grid">
    <label>Type d’événement{record.id?'':' *'}
     <select required={!record.id} value={record.details.eventType||''}
      onChange={e=>onChange({...record,details:{...record.details,eventType:e.target.value}})}>
      <option value="">Choisir un type</option>
      {healthEventTypes.map(type=><option key={type}>{type}</option>)}
     </select>
    </label>
    <HealthField record={record} fieldId="date" onChange={onChange}/>
    <label className="health-field-wide">Intitulé *
     <input required maxLength={200} value={record.title} placeholder="Ex. Chute de plain-pied dans l’atelier"
      onChange={e=>onChange({...record,title:e.target.value})}/>
    </label>
    <HealthField record={record} fieldId="place" onChange={onChange}/>
    <HealthField record={record} fieldId="time" onChange={onChange}/>
    <HealthField record={record} fieldId="circumstances" textArea onChange={onChange}/>
    <HealthField record={record} fieldId="immediate" textArea onChange={onChange}/>
   </div>
   {record.details.sourceSheet&&<small>Source Excel · {record.details.sourceSheet}, ligne {record.details.sourceRow}</small>}
  </section>
  <details className="health-form-card health-form-details" open={visibleContext.some(key=>!!record.details[key])}>
   <summary>Personne et contexte</summary>
   <div className="health-form-grid">{visibleContext.map(key=><HealthField key={key} record={record} fieldId={key} onChange={onChange}/>)}</div>
  </details>
  <details className="health-form-card health-form-details" open={!!(record.description||record.url)}>
   <summary>Notes et document</summary>
   <label>Notes complémentaires<textarea rows={2} maxLength={5000} value={record.description} onChange={e=>onChange({...record,description:e.target.value})}/></label>
   <label>Lien du document / preuve<input type="url" placeholder="https://…" value={record.url} onChange={e=>onChange({...record,url:e.target.value})}/></label>
   {/^https?:\/\//.test(record.url)&&<a className="doclink" href={record.url} target="_blank" rel="noreferrer">Ouvrir le document ↗</a>}
  </details>
 </fieldset>;
}

export function HealthEventFollowupFields({record,ticket,disabled,onChange}:FormProps&{ticket?:HealthTicketFollowup}){
 const hasAnalysis=!!ticket?.analysis;
 const showExternal=!healthEventsWithoutDeclarationFields.includes(record.details.eventType)||externalFields.some(key=>!!record.details[key]);
 return <fieldset disabled={disabled} className="edit-fields health-form-fields">
  <section className="health-form-card" aria-labelledby="health-followup-title">
   <h3 id="health-followup-title">Suivi de l’événement</h3>
   <div className="health-form-grid">
    <label>Statut<select value={record.status} onChange={e=>onChange({...record,status:e.target.value})}>
     {flows[healthEventKind].states.map(status=><option key={status}>{status}</option>)}
    </select></label>
    <label>Priorité<select value={record.priority} onChange={e=>onChange({...record,priority:e.target.value})}>
     {['Haute','Normale','Basse'].map(priority=><option key={priority}>{priority}</option>)}
    </select></label>
    <div className="health-field-wide"><PersonAssignment label="Responsable" id={record.details.ownerId||''} name={record.owner}
     disabled={disabled} onChange={(ownerId,owner)=>onChange({...record,owner,details:{...record.details,ownerId}})}/></div>
    <label>Prochain suivi interne<input type="date" value={record.due} onChange={e=>onChange({...record,due:e.target.value})}/></label>
   </div>
  </section>
  {(!hasAnalysis||!!record.details.analysis)&&<details className="health-form-card health-form-details" open={!hasAnalysis&&record.status==='Clôturé'}>
   <summary>Analyse dans le registre</summary>
   {!hasAnalysis&&<p>Vous pouvez aussi consigner directement les causes dans cette fiche.</p>}
   <HealthField record={record} fieldId="analysis" textArea onChange={onChange}/>
  </details>}
  {showExternal&&<details className="health-form-card health-form-details"
   open={record.status==='Clôturé'||externalFields.some(key=>!!record.details[key])}>
   <summary>Suivi de la déclaration externe</summary>
   <p>Indiquez la date et la référence après la déclaration à l’Assurance Maladie. Le registre sert à en suivre l’avancement.</p>
   <div className="health-form-grid">{externalFields.map(key=><HealthField key={key} record={record} fieldId={key} onChange={onChange}/>)}</div>
   <a className="doclink" href="https://www.ameli.fr/entreprise/vos-salaries/accident-travail-trajet/demarches" target="_blank" rel="noopener noreferrer">Voir les démarches officielles ↗</a>
  </details>}
 </fieldset>;
}
