'use client';
import {TicketSheet} from '@/components/ticket-sheet';
import {TicketRatingBadge} from '@/components/ticket-rating';
import {dashboardIndicatorSeries,isIndicatorSeries,numericTarget,targetReached,type Widget} from '@/lib/unit-dashboard';
import {useViewPreference} from '@/components/view-preference';
import {useEffect,useRef,useState} from 'react';
import {serviceHref} from '@/lib/navigation';
import {AccountGate,type Account} from '@/components/account-gate';
import {HubFrame,hubRequest,useHubMeta,useServiceFilter} from '@/components/hub-layout';
import {AlertDialog,AlertDialogContent,AlertDialogHeader,AlertDialogTitle,AlertDialogDescription,AlertDialogFooter,AlertDialogCancel,AlertDialogAction} from '@/components/ui/alert-dialog';
import {categories,ticketStatuses,ticketUpdatesChannel,newTicket,ticketError,todayParis,auditResultIsGap,type Ticket,type Row,type TicketRelations} from '@/lib/hub';
import {ticketRatingError} from '@/lib/ticket-rating';
import {ListPagination} from '@/components/list-pagination';
import {categoryVisuals} from '@/lib/ticket-visuals';
import {CategoryMark,TeamMark,TicketVisualSelect} from '@/components/ticket-visuals';
import {Plus,CheckSquare,Ticket as TicketIcon,Users,Archive,Clock,ShieldCheck} from 'lucide-react';
import {PersonAvatar} from '@/components/person-avatar';
import {TicketPilotPicker} from '@/components/ticket-search-picker';
function ticketHref(href:string,team:string){const url=new URL(serviceHref(href,team),location.origin);if(new URLSearchParams(location.search).get('view')==='mine')url.searchParams.set('view','mine');return url.pathname+url.search}
export default function Page(){return <AccountGate>{account=><Tickets account={account}/>}</AccountGate>}
function Tickets({account}:{account:Account}){const [team,setTeam]=useServiceFilter();const {meta,error:metaError,ready:metaReady}=useHubMeta(),[rows,setRows]=useState<Row<Ticket>[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[notice,setNotice]=useState(''),[search,setSearch]=useViewPreference('polytechs:tickets:'+account.id+':search',''),[category,setCategory]=useViewPreference('polytechs:tickets:'+account.id+':category',''),[status,setStatus]=useViewPreference('polytechs:tickets:'+account.id+':status',''),[pilotFilter,setPilotFilter]=useViewPreference('polytechs:tickets:'+account.id+':pilotFilter',''),[personalMode,setPersonalMode]=useState(false),[focus,setFocus]=useViewPreference('polytechs:tickets:'+account.id+':focus','all'),[sort,setSort]=useViewPreference('polytechs:tickets:'+account.id+':sort','activity'),[archive,setArchive]=useState(false),[total,setTotal]=useState(0),[stats,setStats]=useState({open:0,late:0,verify:0,mine:0}),[position,setPosition]=useViewPreference('polytechs:tickets:'+account.id+':position',{key:'',page:0}),[edit,setEdit]=useState<Row<Ticket>|null>(null),[confirmClose,setConfirmClose]=useState(false),[baseline,setBaseline]=useState(''),[gmaoContributor,setGmaoContributor]=useState(false),[gmaoDataContributor,setGmaoDataContributor]=useState(false),[comments,setComments]=useState<any[]>([]),[files,setFiles]=useState<any[]>([]),[comment,setComment]=useState(''),[notifyComment,setNotifyComment]=useState(true),[busy,setBusy]=useState(false),[uploading,setUploading]=useState(false),[detailLoading,setDetailLoading]=useState(false),[modalError,setModalError]=useState(''),[modalNotice,setModalNotice]=useState('');const initialized=useRef(false),seq=useRef(0),listSeq=useRef(0),canCreate=account.role!=='reader'&&(account.role==='admin'||!!meta.editableTeams?.length),canEdit=canCreate&&(gmaoContributor||!edit?.id||account.role==='admin'||!!meta.editableTeams&&((baseline?JSON.parse(baseline).teams:edit.data.teams)||[]).length>0&&((baseline?JSON.parse(baseline).teams:edit.data.teams)||[]).every((t:string)=>meta.editableTeams!.includes(t))),dirty=!!edit&&JSON.stringify(edit.data)!==baseline;
const [initialActionId,setInitialActionId]=useState('');
const [relations,setRelations]=useState<TicketRelations>();
const [rank,setRank]=useViewPreference('polytechs:tickets:'+account.id+':rank','');
const filterKey=JSON.stringify([search,category,status,pilotFilter,team,archive,focus,sort,personalMode,rank]);const remotePage=position.key===filterKey?position.page:0;
async function load(){const n=++listSeq.current;setLoading(true);try{const d=await hubRequest('/api/hub?scope=tickets&archive='+(archive?'1':'0')+'&'+new URLSearchParams({team,search,category,status,pilot:pilotFilter,focus,sort,rank,mine:personalMode?'1':'0',page:String(remotePage)}));if(n!==listSeq.current)return;setRows(d.rows);setTotal(d.total);if(remotePage>=d.pages)setPosition({key:filterKey,page:Math.max(0,d.pages-1)});setStats(d.stats||{open:0,late:0,verify:0,mine:0});setError('')}catch(e){if(n===listSeq.current)setError((e as Error).message)}finally{if(n===listSeq.current)setLoading(false)}}
async function open(id:string,actionId='',related=false){
 const n=++seq.current;setDetailLoading(true);setModalError('');setModalNotice('');setError('');
 try{
  const contextTeam=related?'':new URLSearchParams(location.search).get('team')||'';
  const d=await hubRequest('/api/hub?scope=ticket&id='+encodeURIComponent(id)+'&team='+encodeURIComponent(contextTeam));
  if(seq.current!==n)return;
  const target=actionId&&(d.ticket.data as Ticket).actions?.some(action=>action.id===actionId)?actionId:'';
  setInitialActionId(target);
  setGmaoContributor(!!d.gmaoContributor);
  setGmaoDataContributor(!!d.gmaoDataContributor);
  setRelations(d.relations);
  setEdit(d.ticket);setBaseline(JSON.stringify(d.ticket.data));setComments(d.comments);setFiles(d.files);setComment('');
  const href='/tickets?id='+encodeURIComponent(id)+(target?'&action='+encodeURIComponent(target):'')+(d.ticket.data.archivedAt?'&archive=1':'');
  const nextTeam=related&&team&&!d.ticket.data.teams.includes(team)?'':team;
  if(nextTeam!==team)setTeam(nextTeam);
  if(related)setArchive(!!d.ticket.data.archivedAt);
  history.replaceState(null,'',ticketHref(href,nextTeam));
  return true;
 }catch(e){if(seq.current===n){const message=(e as Error).message;if(related)setModalError(message);else setError(message)}}
 finally{if(seq.current===n)setDetailLoading(false)}
}
useEffect(()=>{if(!metaReady||initialized.current)return;initialized.current=true;const q=new URLSearchParams(location.search);setPersonalMode(q.get('view')==='mine');if(q.get('archive')==='1')setArchive(true);if(q.get('id'))open(q.get('id')!,q.get('action')||'');else if(q.has('new')&&canCreate){hubRequest('/api/hub').then(async d=>{if(q.get('vgp')&&q.get('passage')){
 const controlId=q.get('vgp')!,passageId=q.get('passage')!;
 if(account.role!=='admin'&&!d.editableTeams?.includes('qsse'))throw Error('Création de ticket VGP non autorisée.');
 const {record,passages}=await hubRequest('/api/vgp?id='+encodeURIComponent(controlId));
 const passage=passages.find((entry:{id:string})=>entry.id===passageId);
 if(record.kind!=='control'||!passage)throw Error('Passage VGP introuvable.');
 const href='/vgp?id='+encodeURIComponent(controlId)+'&passage='+encodeURIComponent(passageId);
 create('qsse',{title:('Écart VGP · '+record.title).slice(0,200),category:'Sécurité',
  description:['Contrôle : '+record.title,'Passage du '+passage.performed_date,
   record.location?'Site / localisation : '+record.location:'',
   'Résultat du contrôle : '+passage.result,'','Écart constaté :','','Passage et rapport : '+href].join('\n')});
}else if(q.get('indicatorBoard')&&q.get('indicatorId')){const board=await hubRequest('/api/dashboards?id='+encodeURIComponent(q.get('indicatorBoard')!));if(!d.editableTeams?.includes(board.team.id))throw Error('Création de ticket non autorisée pour cette équipe.');const widget=board.board.widgets.find((w:Widget)=>w.id===q.get('indicatorId')&&isIndicatorSeries(w));if(!widget)throw Error('Indicateur introuvable.');const measure=dashboardIndicatorSeries(board.board.widgets).get(widget.id)?.find(m=>m.date===q.get('measurementDate')),target=numericTarget(widget.target);if(!measure||target===undefined||targetReached(Number(measure.value.replace(',','.')),target,widget.targetDirection))throw Error('Cette mesure ne présente plus d’écart à l’objectif.');create(board.team.id,{title:('Écart indicateur · '+widget.title).slice(0,200),description:('Indicateur : '+widget.title+'\nDate de mesure : '+measure.date+'\nValeur : '+measure.value+' '+widget.unit+'\nObjectif : '+(widget.targetDirection==='at-most'?'≤':'≥')+' '+widget.target+' '+widget.unit+'\nCommentaire : '+(measure.text||'—')+'\n\nTableau : /unites?board='+encodeURIComponent(board.id)).slice(0,4000)});history.replaceState(null,'',ticketHref('/tickets?new=1',board.team.id));}else create(d.editableTeams?.includes(q.get('team'))?q.get('team')!:'')}).catch(e=>setError(e.message))}else if(q.get('routine')&&canCreate){setDetailLoading(true);const routineId=q.get('routine')!,date=q.get('date')||todayParis();hubRequest('/api/hub?scope=run&id='+encodeURIComponent(routineId)+'&date='+date).then(d=>{const v=newTicket();v.title=('Écart d’audit · '+d.routine.data.title).slice(0,200);v.teams=d.routine.data.teams;v.pilot=d.routine.data.pilot;v.description=(d.run?.data.answers||[]).filter((a:any)=>auditResultIsGap(a.result)).map((a:any)=>a.label+'\n'+a.comment).join('\n\n')||'Constat relevé lors de la routine.';v.source={routineId,date};setEdit({id:'',revision:0,data:v});setBaseline(JSON.stringify(v))}).catch(e=>setError(e.message)).finally(()=>setDetailLoading(false))}},[metaReady]);
useEffect(()=>{listSeq.current++;setLoading(true);const timer=setTimeout(load,200);return()=>{clearTimeout(timer);listSeq.current++}},[filterKey,remotePage]);
useEffect(()=>{if(!dirty&&!comment)return;const guard=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=''};window.addEventListener('beforeunload',guard);return()=>window.removeEventListener('beforeunload',guard)},[dirty,comment]);
const displayedTicketId=edit?.id;
useEffect(()=>{
 if(!displayedTicketId||dirty||comment||busy||uploading||typeof BroadcastChannel==='undefined')return;
 const channel=new BroadcastChannel(ticketUpdatesChannel);
 channel.onmessage=(event:MessageEvent<unknown>)=>{if(event.data===displayedTicketId)void open(displayedTicketId,initialActionId);};
 return ()=>channel.close();
},[displayedTicketId,initialActionId,dirty,comment,busy,uploading,team,archive]);
function discardAndClose(){seq.current++;setConfirmClose(false);setInitialActionId('');setEdit(null);setComment('');history.replaceState(null,'',ticketHref('/tickets'+(archive?'?archive=1':''),team))}
function close(){if(busy||uploading||confirmClose)return;if(dirty||comment.trim()){setConfirmClose(true);return}discardAndClose()}
function openRelated(id:string,actionId?:string){
 if(dirty||comment.trim())return false;
 void open(id,actionId,true);
 return true;
}
function switchArchive(value:boolean){setArchive(value);setFocus('all');setStatus('');history.replaceState(null,'',ticketHref('/tickets'+(value?'?archive=1':''),team))}
function create(preselected?:string,prefill:Partial<Pick<Ticket,'title'|'description'|'category'>>={}){setGmaoContributor(false);setGmaoDataContributor(false);setRelations(undefined);seq.current++;setDetailLoading(false);const data={...newTicket(),...prefill,teams:preselected!==undefined?(preselected?[preselected]:[]):meta.editableTeams?.includes(team)?[team]:[]};setEdit({id:'',revision:0,data});setBaseline(JSON.stringify(data));setConfirmClose(false);setComments([]);setFiles([]);setComment('');setModalError('');setModalNotice('')}
function patch(v:Partial<Ticket>){setEdit(e=>e&&({...e,data:{...e.data,...v}}))}
function publishTicketChange(id:string,parentId?:string){
 if(typeof BroadcastChannel==='undefined')return;
 const channel=new BroadcastChannel(ticketUpdatesChannel);
 channel.postMessage(id);
 if(parentId)channel.postMessage(parentId);
 channel.close();
}
async function archiveTicket(){if(!edit)return;setBusy(true);setModalError('');try{await hubRequest('/api/hub',{action:'archive-ticket',id:edit.id,revision:edit.revision,archive:!edit.data.archivedAt});publishTicketChange(edit.id,edit.data.parentAction?.ticketId);await open(edit.id);await load()}catch(e){setModalError((e as Error).message)}finally{setBusy(false)}}
async function persistTicket(draft:Row<Ticket>){
 const issue=ticketError(draft.data)||ticketRatingError(draft.data.rating);
 if(issue)throw Error(issue);
 const result=await hubRequest('/api/hub',{action:'ticket',id:draft.id||undefined,revision:draft.revision,data:draft.data});
 const data={...draft.data,rating:result.rating};
 const saved:Row<Ticket>={...draft,data,id:result.id,revision:result.revision,author:draft.author||(!draft.id?account.displayName:undefined)};
 setEdit(saved);setBaseline(JSON.stringify(data));
 history.replaceState(null,'',ticketHref('/tickets?id='+encodeURIComponent(saved.id)+(archive?'&archive=1':''),team));
 publishTicketChange(saved.id,saved.data.parentAction?.ticketId);
 return {saved,actionNotifications:result.actionNotifications||0};
}
async function save(){
 if(!edit||busy)return;
 setBusy(true);setModalError('');
 try{
  const {actionNotifications:count}=await persistTicket(edit);
  setModalNotice(count===1?'Ticket enregistré. Le pilote a reçu la notification d’attribution.':
   count>1?'Ticket enregistré. '+count+' notifications d’attribution envoyées.':'Ticket enregistré.');
  await load();
 }catch(e){setModalError((e as Error).message)}finally{setBusy(false);}
}
async function promoteAction(actionId:string){
 if(!edit||busy||uploading||comment.trim())return;
 setBusy(true);setModalError('');setModalNotice('');
 try{
  if(!edit.data.teams.length)throw Error('Choisissez un service sur le ticket d’origine.');
  const parent=!edit.id||dirty?(await persistTicket(edit)).saved:edit;
  const result=await hubRequest('/api/hub',{action:'create-child-ticket',id:parent.id,revision:parent.revision,actionId});
  publishTicketChange(parent.id);
  if(!await open(result.id))throw Error('Actualisez le ticket d’origine pour retrouver le ticket de rang 2.');
  setModalNotice(result.created?'Ticket de rang 2 créé et relié à l’action d’origine.':'Ce ticket de rang 2 était déjà relié à l’action.');
  await load();
 }catch(e){setModalError((e as Error).message)}finally{setBusy(false);}
}
const recipientIds=edit?[...new Set([edit.data.pilot,...edit.data.responsibles,...edit.data.actions.filter(action=>!action.childTicketId).map(a=>a.pilot)].filter(Boolean))]:[];
async function sendComment(){if(!edit?.id||!comment.trim())return;setBusy(true);setModalError('');try{const r=await hubRequest('/api/hub',{action:'comment',ticketId:edit.id,body:comment,recipients:notifyComment?recipientIds:[]});setComment('');setModalNotice(r.warning||'Commentaire ajouté.');const d=await hubRequest('/api/hub?scope=ticket&id='+edit.id);setComments(d.comments)}catch(e){setModalError((e as Error).message)}finally{setBusy(false)}}
async function notify(){if(!edit?.id)return;setBusy(true);setModalError('');try{const r=await hubRequest('/api/hub',{action:'notify',ticketId:edit.id,recipients:recipientIds});setModalNotice(r.warning||'Responsables notifiés dans le site.')}catch(e){setModalError((e as Error).message)}finally{setBusy(false)}}
async function upload(file:File|undefined){if(!file||!edit?.id)return;if(file.size>15*1024*1024){setModalError('Le fichier dépasse 15 Mo.');return}setUploading(true);setModalError('');try{const body=new FormData();body.set('ticketId',edit.id);body.set('file',file);const r=await fetch('/api/ticket-files',{method:'POST',body}),d:any=await r.json();if(!r.ok)throw Error(d.error);const detail=await hubRequest('/api/hub?scope=ticket&id='+edit.id);setFiles(detail.files);setModalNotice('Pièce jointe ajoutée.')}catch(e){setModalError((e as Error).message)}finally{setUploading(false)}}
const normalize=(s:string)=>s.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLocaleLowerCase('fr');const isMine=(r:Row<Ticket>)=>r.data.pilot===account.id||r.data.responsibles.includes(account.id)||r.data.actions.some(a=>a.pilot===account.id);const scoped=rows.filter(r=>(!personalMode||isMine(r))&&(!team||r.data.teams.includes(team)));const late=(r:Row<Ticket>)=>!!r.data.due&&r.data.due<todayParis()&&r.data.status!=='Clôturé';
const shown=rows;const name=(id:string)=>meta.users.find(u=>u.id===id)?.display_name||'À désigner';const list={rows,page:remotePage,pages:Math.max(1,Math.ceil(total/15)),setPage:(page:number)=>setPosition({key:filterKey,page})};
const canContribute=canEdit||gmaoDataContributor||account.role!=='reader'&&!!edit?.id&&edit.data.teams.length>0&&edit.data.teams.every(t=>meta.contributingTeams?.includes(t));
return <HubFrame active="Tickets" className="tickets-workspace"><div className="hub-heading"><div><span className="ticket-eyebrow">SUIVI DES ACTIONS</span><h1>{personalMode?'Mes tickets':'Tickets'}</h1><p>{personalMode?'Les tickets où vous êtes pilote, responsable à notifier ou pilote d’une action.':'Signaler, attribuer et suivre les actions.'}</p></div>{canCreate&&<div className="board-tools"><a className="outline" href="/maintenance?new=1">Demande d’intervention</a><button className="primary" disabled={detailLoading||busy} onClick={()=>create()}><Plus size={17}/> Ouvrir un ticket</button></div>}</div>{(error||metaError)&&<div className="error" role="alert">{error||metaError}<button onClick={load}>Réessayer</button></div>}{notice&&<div role="status">{notice}</div>}<div className="board-tools" style={{marginBottom:16}}><button className={archive?"outline":"primary"} onClick={()=>switchArchive(false)} aria-pressed={!archive}><TicketIcon size={16}/> Tickets courants</button><button className={archive?"primary":"outline"} onClick={()=>switchArchive(true)} aria-pressed={archive}><Archive size={16}/> Archives</button><a className="outline" href="/plan-actions">Plan d’actions consolidé</a>{account.role==='admin'&&<a className="outline" href="/tickets/import-actions">Historique des imports</a>}</div>{!archive&&!loading&&<div className="ticket-triage">{[['open','À traiter',stats.open,TicketIcon],['late','En retard',stats.late,Clock],['verify','À vérifier',stats.verify,ShieldCheck],['mine','Mes tickets',stats.mine,Users]].map(([k,label,count,Icon]:any)=><button key={k} data-kind={k} aria-pressed={focus===k} onClick={()=>setFocus(focus===k?'all':k)}><span><Icon size={18}/>{label}</span><strong>{count}</strong></button>)}</div>}{archive&&<p className="ticket-archive-intro"><Archive size={18}/> Les dossiers archivés restent consultables avec leurs échanges et pièces jointes. Restaurez-les pour les modifier.</p>}<div className="hub-filters"><input aria-label="Rechercher un ticket" placeholder="Rechercher un ticket…" value={search} onChange={e=>setSearch(e.target.value)}/><TicketVisualSelect label="Catégorie" allLabel="Toutes les catégories" value={category} onChange={setCategory} options={categories.map(c=>({id:c,name:c}))}/><select aria-label="Statut" value={status} onChange={e=>setStatus(e.target.value)}><option value="">Tous les statuts</option>{ticketStatuses.map(s=><option key={s}>{s}</option>)}</select><TicketVisualSelect kind="team" label="Équipe" allLabel="Toutes les équipes" value={team} onChange={setTeam} options={meta.teams}/><TicketPilotPicker label="Filtrer par pilote du ticket ou d’une action" options={meta.users.map(u=>({id:u.id,name:u.display_name}))} value={pilotFilter} onChange={setPilotFilter}/><select aria-label="Trier les tickets" value={sort} onChange={e=>setSort(e.target.value)}><option value="activity">Activité récente</option><option value="priority">Priorité P22</option><option value="due">{archive?'Date d’archivage':'Échéance'}</option><option value="title">Titre</option></select><select aria-label="Filtrer par rang" value={rank} onChange={e=>setRank(e.target.value)}><option value="">Tous les rangs</option><option value="1">Rang 1 · Tickets d’origine</option><option value="2">Rang 2 · Actions détaillées</option></select><button className="outline" onClick={load}>Actualiser</button>{(search||category||status||pilotFilter||team||rank||focus!=='all')&&<button className="filter-reset" onClick={()=>{setSearch('');setCategory('');setStatus('');setPilotFilter('');setTeam('');setRank('');setFocus('all')}}>Effacer les filtres</button>}</div>{loading||detailLoading?<p role="status">Chargement…</p>:<div className="hub-ticket-list">{shown.length>0&&<div className="ticket-list-head" aria-hidden="true"><span>Catégorie</span><span>Ticket / services</span><span>Pilote</span><span>{archive?'Archivage':'Échéance'}</span><span>Actions</span><span>Statut</span></div>}{list.rows.map(r=><button key={r.id} onClick={()=>open(r.id)} className="hub-ticket-row"><span className="hub-tag ticket-category" data-tone={categoryVisuals[r.data.category]?.tone||'other'}><CategoryMark name={r.data.category}/></span><div><strong>{r.data.title}</strong><small>{r.data.teams.length?r.data.teams.map(id=><TeamMark key={id} id={id} name={meta.teams.find(t=>t.id===id)?.name||id}/>):'Équipes à attribuer'}</small>{(r.data.parentAction||r.data.rating?.score)&&<div className="ticket-row-markers">{r.data.parentAction&&<span className="ticket-rank-mark">Rang 2</span>}<TicketRatingBadge rating={r.data.rating}/></div>}</div><span className="ticket-pilot" style={{display:'flex',alignItems:'center',gap:8}}><PersonAvatar id={r.data.pilot} name={name(r.data.pilot)} size={26}/><span data-no-translate>{name(r.data.pilot)}</span></span><span className={'ticket-due '+(!archive&&late(r)?'late':'')}>{archive&&r.data.archivedAt?new Date(r.data.archivedAt).toLocaleDateString('fr-FR'):r.data.due?new Date(r.data.due+'T12:00:00').toLocaleDateString('fr-FR'):'Sans échéance'}</span><span className="ticket-progress" aria-label={r.data.actions.filter(a=>a.done).length+' actions réalisées sur '+r.data.actions.length}><CheckSquare size={15}/>{r.data.actions.filter(a=>a.done).length}/{r.data.actions.length}</span><span className="hub-status" data-status={r.data.status}>{r.data.status}</span></button>)}{!shown.length&&!error&&<div className="hub-empty">Aucun ticket pour cette sélection.<p>{search||category||status||pilotFilter||team||rank?'Élargissez les filtres pour retrouver un ticket.':'Les problèmes signalés et leurs actions apparaîtront ici.'}</p></div>}</div>}{!loading&&!detailLoading&&<ListPagination page={list.page} pages={list.pages} total={total} onChange={list.setPage}/>}
<TicketSheet edit={edit} initialActionId={initialActionId} account={account} meta={meta} canEdit={canEdit} canContribute={canContribute} dirty={dirty} busy={busy||detailLoading}
 patch={patch} close={close} save={save} modalError={modalError} modalNotice={modalNotice} uploading={uploading}
 relations={relations} onOpenRelated={openRelated} onPromoteAction={canEdit&&(account.role==='admin'||edit?.data.teams.every(id=>meta.editableTeams?.includes(id)))?promoteAction:undefined}
 comments={comments} files={files} comment={comment} notifyComment={notifyComment} recipientIds={recipientIds}
 archiveTicket={archiveTicket} upload={upload} setComment={setComment} setNotifyComment={setNotifyComment} sendComment={sendComment} notify={notify}>
    <AlertDialog open={confirmClose} onOpenChange={setConfirmClose}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Fermer sans enregistrer ?</AlertDialogTitle><AlertDialogDescription>Les modifications du ticket et le commentaire non publié seront perdus. Les éléments déjà enregistrés sont conservés.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Continuer la saisie</AlertDialogCancel><AlertDialogAction onClick={discardAndClose}>Fermer sans enregistrer</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
</TicketSheet></HubFrame>
}
