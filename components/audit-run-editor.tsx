'use client';
import {useEffect,useId,useRef,useState} from 'react';
import {Camera,ChevronDown,ChevronLeft,ChevronRight,CircleAlert,Download,FileCheck2,LoaderCircle,Plus,ExternalLink,Save,Trash2} from 'lucide-react';
import {auditConformityChoices,auditCriteria,auditGradeCounts,auditPrioritySections,auditQuestionType,auditResultIsGap,auditScore,auditSections,newTicket,ticketError as validateTicket,type Routine,type Run,type Row,type Ticket} from '@/lib/hub';
import {hubRequest} from '@/lib/hub-request';
import {TicketSheet} from '@/components/ticket-sheet';
import {useConfirmation} from '@/components/use-confirmation';
import type {Account} from '@/components/account-gate';
import type {Meta} from '@/components/hub-layout';
import './audit-run-editor.css';

type LinkedAuditTicket={id:string;title:string;status:string;questionId:string};
type TicketDraft={questionId:string;data:Ticket;baseline:string};
export type AuditEditorState={routine:Row<Routine>;date:string;revision:number;data:Run;tickets?:LinkedAuditTicket[]};
type Props={audit:AuditEditorState;account:Account;meta:Meta;canFill:boolean;canEdit:boolean;busy:boolean;dirty:boolean;team:string;onChange:(data:Run)=>void;onSave:()=>Promise<{data:Run;revision:number}|null>;onSaved:(data:Run,revision:number)=>void;onBusy:(busy:boolean)=>void;onError:(error:string)=>void};
const dateLabel=(value:string)=>{const date=new Date(value);return Number.isNaN(date.getTime())?'Date non renseignée':new Intl.DateTimeFormat('fr-FR',{timeZone:'Europe/Paris',dateStyle:'medium',timeStyle:'short'}).format(date)};

export function AuditRunEditor({audit,account,meta,canFill,canEdit,busy,dirty,team,onChange,onSave,onSaved,onBusy,onError}:Props){
  const [downloading,setDownloading]=useState(false),score=auditScore(audit.data.answers),writable=canFill&&audit.routine.data.active;
  const scale=audit.data.conformityScale??audit.routine.data.conformityScale;
  const fourLevel=scale==='four-level';
  const sections=auditSections(audit.data.answers);
  const [selectedSection,setSelectedSection]=useState('');
  const sectionName=sections.some(section=>section.title===selectedSection)?selectedSection:sections[0]?.title??'';
  const sectionIndex=sections.findIndex(section=>section.title===sectionName);
  const visibleSections=fourLevel?sections.filter(section=>section.title===sectionName):sections;
  const criteria=fourLevel?auditCriteria(audit.data.answers).filter(criterion=>criterion.score.applicable):[];
  const priority=fourLevel?auditPrioritySections(sections,'NOK'):[];
  const nokCount=priority.reduce((total,section)=>total+section.points.length,0);
  const pointPrefix=useId();
  const [targetPoint,setTargetPoint]=useState<{id:string}|null>(null);
  const [ticketDraft,setTicketDraft]=useState<TicketDraft|null>(null);
  const [tickets,setTickets]=useState<LinkedAuditTicket[]>(audit.tickets??[]);
  const [ticketError,setTicketError]=useState(''),[ticketMessage,setTicketMessage]=useState<{questionId:string;text:string}|null>(null),[ticketSaving,setTicketSaving]=useState(false);
  const ticketPoint=useRef<HTMLElement|null>(null);
  const {askConfirm,confirmation}=useConfirmation();
  const ticketDirty=!!ticketDraft&&JSON.stringify(ticketDraft.data)!==ticketDraft.baseline;
  useEffect(()=>{
   if(!targetPoint)return;
   const point=document.getElementById(pointPrefix+'-'+targetPoint.id);
   point?.focus({preventScroll:true});
   point?.scrollIntoView({block:'nearest'});
  },[pointPrefix,targetPoint]);

  function showPoint(section:string,id:string){
   setSelectedSection(section);
   setTargetPoint({id});
  }
  async function closeTicket(){
   if(ticketSaving)return;
   if(ticketDirty&&!await askConfirm('Les modifications apportées au ticket seront perdues.'))return;
   setTicketDraft(null);
  }

  function openTicket(answer:Run['answers'][number],point:HTMLElement|null){
   ticketPoint.current=point;
   setTicketError('');setTicketMessage(null);
   const data:Ticket={
    ...newTicket(),teams:[...audit.routine.data.teams],title:['Écart d’audit',fourLevel?answer.section:'',answer.label].filter(Boolean).join(' · ').slice(0,200),
    description:[
     'Audit : '+(audit.data.routineTitle||audit.routine.data.title)+' · '+audit.date.split('-').reverse().join('/'),
     audit.data.location?'Lieu : '+audit.data.location:'',
     fourLevel&&answer.section?'Secteur : '+answer.section:'',
     fourLevel?'Résultat : '+answer.result+' · '+answer.label:'Point non conforme : '+answer.label,
     answer.comment?'Observation : '+answer.comment:'',
    ].filter(Boolean).join('\n'),
    category:'Autre',
   };
   setTicketDraft({questionId:answer.id,data,baseline:JSON.stringify(data)});
  }
  async function saveTicket(){
   if(!ticketDraft||ticketSaving||busy)return;
   const issue=validateTicket(ticketDraft.data);
   if(issue){setTicketError(issue);return}
   setTicketSaving(true);setTicketError('');
   try{
    let revision=audit.revision;
    if(dirty||!revision){
     const saved=await onSave();
     if(!saved)throw Error('Le compte rendu n’a pas été enregistré. Fermez cette fenêtre pour voir le détail.');
     revision=saved.revision;
    }
    onBusy(true);
    const {questionId,data}=ticketDraft;
    const result=await hubRequest('/api/hub',{action:'audit-ticket',routineId:audit.routine.id,date:audit.date,runRevision:revision,questionId,data});
    setTickets(current=>[...current.filter(ticket=>ticket.questionId!==questionId),result]);
    setTicketMessage({questionId,text:result.created?('Ticket créé. '+(result.warning||'Vous pouvez poursuivre l’audit.')):'Le ticket déjà lié est disponible.'});
    setTicketDraft(null);
   }catch(error){setTicketError((error as Error).message)}
   finally{setTicketSaving(false);onBusy(false)}
  }

  const fileUrl=(id:string)=>'/api/routine-files?routine='+encodeURIComponent(audit.routine.id)+'&date='+audit.date+'&id='+encodeURIComponent(id)+'&team='+encodeURIComponent(team);
  async function upload(questionId:string,file:File,caption:string){
    onError('');try{
      let saved={data:audit.data,revision:audit.revision};if(dirty||!audit.revision){const result=await onSave();if(!result)return false;saved=result}
      onBusy(true);
      const image=await compressPhoto(file),form=new FormData();form.set('file',image,file.name);form.set('revision',String(saved.revision));form.set('questionId',questionId);form.set('caption',caption);
      const response=await fetch('/api/routine-files?routine='+encodeURIComponent(audit.routine.id)+'&date='+audit.date,{method:'POST',body:form,credentials:'same-origin'});const result=await response.json() as {error?:string;data:Run;revision:number};if(!response.ok)throw Error(result.error||'Ajout de la photo impossible.');onSaved(result.data,result.revision);return true;
    }catch(e){onError((e as Error).message);return false}finally{onBusy(false)}
  }
  async function remove(id:string){onError('');try{let saved={data:audit.data,revision:audit.revision};if(dirty){const result=await onSave();if(!result)return;saved=result}onBusy(true);const response=await fetch('/api/routine-files?routine='+encodeURIComponent(audit.routine.id)+'&date='+audit.date,{method:'DELETE',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,revision:saved.revision})});const result=await response.json() as {error?:string;data:Run;revision:number};if(!response.ok)throw Error(result.error||'Retrait impossible.');onSaved(result.data,result.revision)}catch(e){onError((e as Error).message)}finally{onBusy(false)}}
  async function download(){onError('');setDownloading(true);onBusy(true);try{const response=await fetch('/api/routines/report?routine='+encodeURIComponent(audit.routine.id)+'&date='+audit.date+'&revision='+audit.revision+'&team='+encodeURIComponent(team),{credentials:'same-origin',cache:'no-store'});if(!response.ok){const result=await response.json() as {error?:string;data:Run;revision:number};throw Error(result.error||'Téléchargement impossible.')}const blob=await response.blob(),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='audit-'+audit.date+'-v'+audit.revision+'.pdf';link.click();setTimeout(()=>URL.revokeObjectURL(url),10000)}catch(e){onError((e as Error).message)}finally{setDownloading(false);onBusy(false)}}
  function changeAnswer(id:string,patch:Partial<Run['answers'][number]>){onChange({...audit.data,completed:false,answers:audit.data.answers.map(a=>a.id===id?{...a,...patch}:a)})}
  const photos=(id:string)=><AuditPhotos photos={(audit.data.photos||[]).filter(p=>p.questionId===id)} disabled={busy||!writable||audit.data.completed} url={fileUrl} onUpload={(file,caption)=>upload(id,file,caption)} onRemove={remove}/>;
  return <div className="audit-run">
    <section className={'audit-summary'+(fourLevel?' audit-summary--four-level':'')} aria-label="Résultats de l’audit">
      <div className="audit-score" style={{'--audit-score':(score.percent||0)*3.6+'deg'} as React.CSSProperties}><strong>{score.percent===null?'—':score.percent+' %'}</strong></div>
      <div><span className="audit-eyebrow">{audit.data.completed?'Compte rendu terminé':audit.revision?'Compte rendu en cours':'Audit à démarrer'}</span><h3>Résultats de l’audit</h3>
       {fourLevel?<><p>{score.applicable}/{score.total-score.information} points évalués · {sections.length} secteurs</p><AuditGradeList grades={auditGradeCounts(audit.data.answers)}/></>:<p>{score.conform} conforme(s) · {score.nonconform} non conforme(s) · {score.na} N/A · {score.requiredPending} obligatoire(s) à compléter{score.information>0&&<> · {score.information} champ(s) de contexte</>}</p>}
      </div>
    </section>
    {nokCount>0&&<details className="audit-nok-summary">
      <summary>
       <CircleAlert size={20} aria-hidden="true"/>
       <span><strong>NOK à traiter</strong><small>{nokCount} point{nokCount===1?'':'s'} · {priority.length} secteur{priority.length===1?'':'s'}</small></span>
       <ChevronDown size={18} className="audit-nok-chevron" aria-hidden="true"/>
      </summary>
      <ul className="audit-nok-sectors">{priority.map(section=><li key={section.title}>
       <div><strong>{section.title}</strong><span>{section.points.length} NOK</span></div>
       <ul>{section.points.map(point=><li key={point.id}><button type="button" onClick={()=>showPoint(section.title,point.id)}>{point.label}</button></li>)}</ul>
      </li>)}</ul>
    </details>}
    <p className="audit-score-rule">{fourLevel?'Le taux de conformité correspond aux réponses Très bien et OK rapportées aux points évalués.':'Score calculé sur les points évalués applicables. Les N/A et les champs de contexte sont exclus du score. Les réponses et preuves obligatoires sont vérifiées avant de terminer.'}</p>
    {fourLevel&&criteria.length>0&&<details className="audit-criteria-summary">
     <summary>Résultats par critère</summary>
     <ul>{criteria.map(criterion=><li key={criterion.title}><strong>{criterion.title}</strong><AuditGradeList grades={criterion.grades}/><span>{criterion.score.percent} %</span></li>)}</ul>
    </details>}
    <div className="audit-report-toolbar"><button className="outline" type="button" disabled={busy||dirty||!audit.revision} onClick={download}>{downloading?<LoaderCircle size={16}/>:<Download size={16}/>} Télécharger le PDF</button><small>{dirty?'Enregistrez vos modifications pour actualiser le PDF.':audit.revision?'PDF généré à partir de la version '+audit.revision:'Démarrez l’audit pour enregistrer son heure de début.'}</small></div>
    {audit.data.startedAt&&<p className="audit-timing">Début : {dateLabel(audit.data.startedAt)} · {audit.data.startedBy}{audit.data.completedAt&&<> · Fin : {dateLabel(audit.data.completedAt)}</>}</p>}
    <fieldset className="hub-fields" disabled={busy||!writable}>
      <div className="hub-form-grid"><label>Lieu / bâtiment / atelier<input maxLength={200} value={audit.data.location||''} onChange={e=>onChange({...audit.data,location:e.target.value,completed:false})} placeholder="Ex. Production · bâtiment A"/></label><label>Personnes auditées<input maxLength={200} value={audit.data.auditee||''} onChange={e=>onChange({...audit.data,auditee:e.target.value,completed:false})} placeholder="Nom, fonction ou équipe"/></label></div>
    </fieldset>
    {!audit.revision&&writable&&<button type="button" className="primary" disabled={busy} onClick={onSave}><FileCheck2 size={17}/>Démarrer l’audit</button>}
    <p className="hub-prewrap">{audit.data.routineDescription??audit.routine.data.description}</p>
    {fourLevel&&sections.length>1&&<nav className="audit-sector-nav" aria-label="Parcours des secteurs">
     <label>Secteur à contrôler<select value={sectionName} onChange={event=>setSelectedSection(event.target.value)}>
      {sections.map(section=><option key={section.title} value={section.title}>{section.title} · {section.score.applicable}/{section.score.total}</option>)}
     </select></label>
     <div><button type="button" className="outline" disabled={sectionIndex<1} onClick={()=>setSelectedSection(sections[sectionIndex-1].title)} aria-label="Secteur précédent"><ChevronLeft size={17}/></button>
      <span>{sectionIndex+1}/{sections.length}</span>
      <button type="button" className="outline" disabled={sectionIndex>=sections.length-1} onClick={()=>setSelectedSection(sections[sectionIndex+1].title)} aria-label="Secteur suivant"><ChevronRight size={17}/></button></div>
    </nav>}
    {visibleSections.map(section=><section className="audit-theme" key={section.title}><header><h3>{section.title}</h3><span>{section.score.percent===null?(fourLevel?'À évaluer':'N/A'):section.score.percent+' %'} · {section.score.conform}/{section.score.applicable}</span></header>{section.answers.map(answer=>{const type=auditQuestionType(answer);return <article className="audit-point" id={pointPrefix+'-'+answer.id} tabIndex={-1} key={answer.id} data-result={answer.result}><fieldset disabled={busy||!writable}><label className="audit-point-label"><strong>{answer.label}{answer.required!==false?' *':fourLevel?'':' (facultatif)'}</strong>{type==='conformity'&&<select aria-label={'Résultat : '+answer.label} value={answer.result} onChange={e=>changeAnswer(answer.id,{result:e.target.value})}><option value="À faire" disabled={audit.routine.data.binaryConformity}>{audit.routine.data.binaryConformity?'Choisir un résultat':fourLevel?'Non évalué':'À faire'}</option>{auditConformityChoices(audit.routine.data.binaryConformity,scale).map(v=><option key={v}>{v}</option>)}</select>}</label>{answer.help&&<p className="audit-answer-help">{answer.help}</p>}{type==='text'&&<textarea aria-label={'Réponse : '+answer.label} placeholder="Votre réponse…" rows={3} maxLength={3000} value={answer.value||''} onChange={e=>changeAnswer(answer.id,{value:e.target.value})}/>} {['number','date'].includes(type)&&<input className="audit-answer-value" aria-label={'Réponse : '+answer.label} type={type==='number'?'number':'date'} step={type==='number'?'any':undefined} value={answer.value||''} onChange={e=>changeAnswer(answer.id,{value:e.target.value})}/>}<textarea aria-label={'Observation : '+answer.label} placeholder={type==='conformity'?'Décrivez votre observation…':'Observation complémentaire (facultatif)'} rows={2} maxLength={3000} value={answer.comment} onChange={e=>changeAnswer(answer.id,{comment:e.target.value})}/>{auditResultIsGap(answer.result)&&answer.evidence&&answer.evidence!=='none'&&<small className="audit-evidence-hint">Pour terminer : {answer.evidence==='both'?'une observation et une photo sont obligatoires':answer.evidence==='photo'?'une photo est obligatoire':'une observation est obligatoire'} pour ce point.</small>}</fieldset>{answer.author&&answer.updatedAt&&<small className="audit-observation-author">{answer.author} · {dateLabel(answer.updatedAt)}</small>}{photos(answer.id)}
    {tickets.filter(ticket=>ticket.questionId===answer.id).map(ticket=><a key={ticket.id} className="outline audit-ticket-link" target="_blank" rel="noopener noreferrer" href={'/tickets?id='+encodeURIComponent(ticket.id)}><ExternalLink size={16}/>Ticket lié · {ticket.status}<span className="sr-only"> (nouvel onglet)</span></a>)}
    {auditResultIsGap(answer.result)&&canEdit&&writable&&!tickets.some(ticket=>ticket.questionId===answer.id)&&
     <button className="outline audit-ticket-link" type="button" disabled={busy} onClick={event=>openTicket(answer,event.currentTarget.closest('.audit-point'))}><Plus size={16}/>Créer un ticket</button>}
    {ticketMessage?.questionId===answer.id&&<p role="status" className="success">{ticketMessage.text}</p>}
    </article>})}</section>)}
    <fieldset className="hub-fields" disabled={busy||!writable}><label>Synthèse et autres observations<textarea rows={4} maxLength={10000} value={audit.data.notes} onChange={e=>onChange({...audit.data,notes:e.target.value,completed:false})}/></label></fieldset>
    <section className="audit-general-photos"><h3>Photos générales</h3>{photos('')}</section>
    {!audit.routine.data.active&&<p>Routine suspendue : ce compte rendu est conservé en lecture seule.</p>}
    {writable&&<div className="audit-save-area"><label className="hub-check"><input disabled={busy} type="checkbox" checked={audit.data.completed} onChange={e=>onChange({...audit.data,completed:e.target.checked})}/> Audit terminé</label><small>{score.requiredPending?`${score.requiredPending} réponse(s) obligatoire(s) à compléter.`:fourLevel?(score.applicable?'Vérifiez votre tournée avant de terminer.':'Évaluez au moins un point pour terminer.'):'Réponses obligatoires renseignées. Les preuves requises seront vérifiées à l’enregistrement.'}</small><button className="primary" type="button" disabled={busy} onClick={onSave}><Save size={16}/>{busy?'Enregistrement…':'Enregistrer le compte rendu'}</button></div>}
    <TicketSheet edit={ticketDraft?{id:'',revision:0,data:ticketDraft.data}:null} account={account} meta={meta}
     canEdit={canEdit} canContribute={canEdit} dirty={ticketDirty} busy={ticketSaving}
     patch={value=>setTicketDraft(current=>current&&({...current,data:{...current.data,...value}}))}
     close={()=>void closeTicket()} save={()=>void saveTicket()} saveLabel="Enregistrer et reprendre l’audit" modalError={ticketError}
     onCloseAutoFocus={event=>{if(ticketPoint.current){event.preventDefault();ticketPoint.current.focus({preventScroll:true})}}}>
     {confirmation}
    </TicketSheet>
  </div>;
}

function AuditGradeList({grades}:{grades:ReturnType<typeof auditGradeCounts>}){
 return <ul className="audit-grade-list">{grades.map(({label,count})=><li key={label} data-grade={label}><span>{label}</span><strong>{count}</strong></li>)}</ul>;
}

function AuditPhotos({photos,disabled,url,onUpload,onRemove}:{photos:NonNullable<Run['photos']>;disabled:boolean;url:(id:string)=>string;onUpload:(file:File,caption:string)=>Promise<boolean>;onRemove:(id:string)=>void}){const [adding,setAdding]=useState(false),[caption,setCaption]=useState('');return <div className="audit-photos"><div className="audit-photo-grid">{photos.map(p=><figure key={p.id}><a href={url(p.id)} target="_blank" rel="noreferrer"><img src={url(p.id)} alt={p.caption||p.name} loading="lazy"/></a><figcaption>{p.caption||p.name}<small>{p.author} · {dateLabel(p.createdAt)}</small></figcaption>{!disabled&&<button type="button" aria-label={'Retirer la photo '+(p.caption||p.name)} onClick={()=>onRemove(p.id)}><Trash2 size={14}/></button>}</figure>)}</div>{!disabled&&(adding?<div className="audit-photo-add"><label>Légende de la photo<input maxLength={500} value={caption} onChange={e=>setCaption(e.target.value)} placeholder="Décrire le constat ou la preuve"/></label><label className="outline audit-photo-file"><Camera size={16}/>Choisir une photo<input type="file" accept="image/jpeg,image/png,image/webp" onChange={async e=>{const file=e.target.files?.[0];e.target.value='';if(file&&await onUpload(file,caption)){setAdding(false);setCaption('')}}}/></label><button type="button" className="outline" onClick={()=>setAdding(false)}>Annuler</button></div>:<button type="button" className="audit-add-photo" onClick={()=>setAdding(true)}><Camera size={15}/>Ajouter une photo</button>)}</div>}

async function compressPhoto(file:File):Promise<Blob>{
  if(file.size>20*1024*1024)throw Error('Choisissez une image de moins de 20 Mo.');
  const bitmap=await createImageBitmap(file);try{const factor=Math.min(1,1800/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*factor));canvas.height=Math.max(1,Math.round(bitmap.height*factor));const context=canvas.getContext('2d');if(!context)throw Error('Préparation de la photo indisponible.');context.fillStyle='#ffffff';context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(bitmap,0,0,canvas.width,canvas.height);return await new Promise<Blob>((resolve,reject)=>canvas.toBlob(blob=>blob&&blob.size<=2*1024*1024?resolve(blob):reject(Error('Photo trop volumineuse après compression.')),'image/jpeg',0.82))}finally{bitmap.close()}
}
