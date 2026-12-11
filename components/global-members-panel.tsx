'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import {SearchSelect} from '@/components/search-select';
import {preparePhoto} from '@/lib/profile-photo';
import {functionRoles,type FunctionRole} from '@/lib/function-role-labels';
import {UsersRound,ShieldCheck,Search,Plus,RefreshCw,Mail,Building2,ArrowUpRight,KeyRound,UserRound,CheckCircle2,AlertCircle,SlidersHorizontal,HardHat,Camera,Trash2,UserRoundCheck,UserRoundX} from 'lucide-react';
import type {Account} from '@/components/account-gate';
import {Dialog,DialogContent,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import {ConfirmDialog} from '@/components/confirm-dialog';
import {ListPagination,useListPage} from '@/components/list-pagination';
import {TeamMark} from '@/components/ticket-visuals';
import {PersonAvatar} from '@/components/person-avatar';
import './global-members.css';
type User={id:string;username:string;display_name:string;role:Account['role'];must_change_password:number;email:string|null;created_at:string;disabled_at:string|null;photo_updated_at:string|null;epi_manager:number;function_roles:string};
type Team={id:string;name:string;rank:number};
type Membership={team_id:string;user_id:string;level:string};
type Data={users:User[];teams:Team[];members:Membership[];settings:{team_id:string;restricted:number}[];emailSecurity:{configured:boolean;required:boolean}};
function assignedFunctions(user:User):string[]{try{return JSON.parse(user.function_roles||'[]')}catch{return []}}
const missions={...functionRoles,epi_manager:{label:'Gestionnaire EPI',description:'Gérer les références, le stock, les photos et les dotations EPI.'}};
type Mission=keyof typeof missions;
const missionIds=Object.keys(missions) as Mission[];
function holdsMission(user:User,mission:Mission){
 return mission==='epi_manager'?!!user.epi_manager:assignedFunctions(user).includes(mission);
}
function missionRestriction(user:User,mission:Mission){
 if(mission==='epi_manager'&&user.role==='admin')return 'Accès inclus dans le rôle global';
 if(user.role==='reader'&&mission!=='cse_representative')return 'Compte contributeur requis';
 return '';
}
const roleNames={admin:'Administrateur global',editor:'Contributeur',reader:'Lecteur'};
const levelNames:Record<string,string>={none:'Non membre',viewer:'Consultation',user:'Utilisateur',contributor:'Coordinateur',team_admin:'Administrateur d’équipe'};
const normalize=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('fr');
const blank={displayName:'',email:'',password:'',role:'reader'};
type AccountFilter=''|'active'|'disabled';
type PendingChange={
 path:string;
 body:Record<string,unknown>;
 description:string;
 title?:string;
 confirmLabel?:string;
 selfLogout?:boolean;
};
const accountDate=new Intl.DateTimeFormat('fr-FR',{dateStyle:'long',timeZone:'Europe/Paris'});
function AccountStatus({user}:{user:User}){
 if(user.disabled_at)return <span className="member-state is-disabled"><UserRoundX size={14} aria-hidden="true"/> Compte désactivé</span>;
 if(user.must_change_password)return <span className="member-state needs-review">Mot de passe à modifier</span>;
 return <span className="member-state"><UserRoundCheck size={14} aria-hidden="true"/> Compte actif</span>;
}
export function GlobalMembersPanel({account}:{account:Account}){
 const [directory,setDirectory]=useState<'people'|'roles'>('people');
 const [mission,setMission]=useState<Mission>('ged_reviewer'),[candidate,setCandidate]=useState('');
 const photoInput=useRef<HTMLInputElement>(null);
 const [accountFilter,setAccountFilter]=useState<AccountFilter>('');
 const [data,setData]=useState<Data|null>(null),[error,setError]=useState(''),[notice,setNotice]=useState(''),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[query,setQuery]=useState(''),[roleFilter,setRoleFilter]=useState(''),[teamFilter,setTeamFilter]=useState(''),[attention,setAttention]=useState(''),[selected,setSelected]=useState(''),[detailTab,setDetailTab]=useState<'roles'|'services'|'identity'|'security'>('services'),[createOpen,setCreateOpen]=useState(false),[draft,setDraft]=useState(blank),[name,setName]=useState(''),[email,setEmail]=useState(''),[adminPassword,setAdminPassword]=useState(''),[serviceSearch,setServiceSearch]=useState(''),[pending,setPending]=useState<PendingChange|null>(null);
 async function load(){setLoading(true);try{const [a,b]=await Promise.all([fetch('/api/users',{cache:'no-store'}),fetch('/api/team-access',{cache:'no-store'})]);const [users,teams]=await Promise.all([a.json(),b.json()]) as [Pick<Data,'users'|'emailSecurity'>&{error?:string},Pick<Data,'teams'|'members'|'settings'>&{error?:string}];if(!a.ok||!b.ok)throw Error(users.error||teams.error||'Membres indisponibles.');setData({users:users.users,teams:teams.teams,members:teams.members,settings:teams.settings,emailSecurity:users.emailSecurity});setError('')}catch(e){setError((e as Error).message)}finally{setLoading(false)}}
 useEffect(()=>{if(account.role==='admin'){if(new URLSearchParams(location.search).get('vue')==='roles')setDirectory('roles');void load()}},[account.role]);
 const user=data?.users.find(u=>u.id===selected);
 useEffect(()=>{setName(user?.display_name||'');setEmail(user?.email||'');setAdminPassword('');setServiceSearch('')},[selected,user?.display_name,user?.email]);
 async function save(path:string,body:Record<string,unknown>,selfLogout=false){if(busy)return null;setBusy(true);setError('');setNotice('');try{const r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),d=await r.json() as {error?:string;id?:string;ok?:boolean};if(!r.ok){if(r.status===409)await load();throw Error(d.error||'Enregistrement impossible.')}if(selfLogout){location.reload();return d}await load();
 if(body.action==='function-role'||body.action==='epi-manager'){
  const id=body.action==='epi-manager'?'epi_manager':body.functionRole as Mission;
  const member=data?.users.find(u=>u.id===body.id);
  setCandidate('');setNotice(missions[id].label+(body.enabled?' · rôle attribué à ':' · rôle retiré à ')+(member?.display_name||'ce membre')+'.');
  return d;
 }
 if(body.action==='account-status'){
  setNotice(body.disabled?'Compte désactivé. Ses sessions ont été fermées.':'Compte réactivé. Le membre peut se reconnecter.');
  return d;
 }
 setNotice(body.action==='create'?'Compte créé. Attribuez maintenant ses services.':'Modification enregistrée. Les droits sont appliqués immédiatement.');return d}catch(e){setError((e as Error).message);return null}finally{setBusy(false)}}
 async function changeMemberPhoto(file?:File,remove=false){
  if(!user||busy||!remove&&!file)return;
  if(file&&(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>12_000_000)){setError('Choisissez une image JPEG, PNG ou WebP de 12 Mo maximum.');return}
  const userId=user.id;setBusy(true);setError('');setNotice('');
  try{const photo=file?await preparePhoto(file):undefined;const r=await fetch('/api/profile?user='+encodeURIComponent(userId),{method:remove?'DELETE':'PUT',headers:photo?{'Content-Type':photo.type}:undefined,body:photo});const result=await r.json() as {error?:string};if(!r.ok)throw Error(result.error||'Modification de la photo impossible.');await load();window.dispatchEvent(new CustomEvent('polytechs:profile-photo',{detail:userId}));setNotice(remove?'Photo supprimée.':'Photo du membre enregistrée.')}
  catch(e){setError((e as Error).message||'Impossible de lire cette photo.')}finally{setBusy(false)}
 }
 const visible=useMemo(()=>data?.users.filter(u=>{
  if(accountFilter&&Boolean(u.disabled_at)!==(accountFilter==='disabled'))return false;
  const memberships=data.members.filter(m=>m.user_id===u.id),teams=memberships.map(m=>data.teams.find(t=>t.id===m.team_id)?.name||'').join(' ');
  return (!query||normalize([u.display_name,u.email||'',teams,roleNames[u.role],u.epi_manager?'Gestionnaire EPI':'',assignedFunctions(u).map(role=>functionRoles[role as FunctionRole]?.label||'').join(' ')].join(' ')).includes(normalize(query)))&&(!roleFilter||u.role===roleFilter)&&(!teamFilter||u.role==='admin'||memberships.some(m=>m.team_id===teamFilter))&&(!attention||attention==='email'&&!u.email||attention==='unassigned'&&u.role!=='admin'&&!memberships.length||attention==='password'&&!!u.must_change_password);
 }).sort((a,b)=>a.display_name.localeCompare(b.display_name,'fr'))||[],[data,query,roleFilter,teamFilter,attention,accountFilter]);
 const list=useListPage(visible,[query,roleFilter,teamFilter,attention,accountFilter].join('|'),15);
 if(account.role!=='admin')return <p role="alert">Gestion globale réservée aux administrateurs.</p>;
 const restricted=(t:Team)=>t.id==='rh'||data?.settings.find(s=>s.team_id===t.id)?.restricted!==0;
 function openUser(u:User){setError('');setNotice('');setDetailTab('roles');setSelected(u.id)}
 function clearFilters(){setRoleFilter('');setAttention('');setTeamFilter('');setAccountFilter('');setQuery('')}
 const activeFilters=Boolean(query||roleFilter||teamFilter||attention||accountFilter);
 function toggleAccountStatus(member:User){
  const disabled=!member.disabled_at;
  const label=disabled?'Désactiver le compte':'Réactiver le compte';
  setPending({
   path:'/api/users',
   body:{action:'account-status',id:member.id,disabled,expectedDisabledAt:member.disabled_at??null},
   title:label,
   confirmLabel:label,
   description:disabled
    ? 'Fermer les sessions de '+member.display_name+' et bloquer ses prochaines connexions, y compris pour les scans EPI ? Ses contributions et ses affectations seront conservées.'
    : 'Redonner à '+member.display_name+' l’accès à ses services et à ses rôles ? Une nouvelle connexion sera nécessaire.',
  });
 }
 function toggleMission(member:User,id:Mission){
  const enabled=holdsMission(member,id);
  setPending({path:'/api/users',body:{action:id==='epi_manager'?'epi-manager':'function-role',id:member.id,...(id==='epi_manager'?{}:{functionRole:id}),enabled:!enabled,expected:enabled},description:(enabled?'Retirer':'Attribuer')+' le rôle « '+missions[id].label+' » à '+member.display_name+' ?'});
 }
 const holders=data?.users.filter(u=>holdsMission(u,mission))||[];
 const eligible=data?.users.filter(u=>!u.disabled_at&&!holdsMission(u,mission)&&!missionRestriction(u,mission))||[];
 return <section className="global-members">
  <header className="members-heading"><div className="members-heading-icon"><UsersRound size={25}/></div><div><span className="members-eyebrow">ADMINISTRATION GLOBALE</span><h1>Membres et accès</h1><p>Toutes les personnes, leurs comptes et leurs services, au même endroit.</p></div><div className="members-heading-actions"><button type="button" className="outline" disabled={busy||loading} onClick={()=>void load()}><RefreshCw size={16}/> Actualiser</button><button type="button" className="primary" disabled={busy} onClick={()=>{setDraft(blank);setError('');setCreateOpen(true)}}><Plus size={17}/> Ajouter une personne</button></div></header>
  {error&&!selected&&!createOpen&&<p className="error" role="alert">{error}</p>}{notice&&!selected&&!createOpen&&<p className="success" role="status">{notice}</p>}
  {data&&<><nav className="members-mode" aria-label="Gestion des accès">
   <button aria-pressed={directory==='people'} onClick={()=>setDirectory('people')}><UsersRound size={17}/> Par personne</button>
   <button aria-pressed={directory==='roles'} onClick={()=>setDirectory('roles')}><ShieldCheck size={17}/> Par rôle</button>
  </nav>{directory==='roles'?<section className="members-role-board">
   <label>Rôle fonctionnel<select value={mission} onChange={e=>{setMission(e.target.value as Mission);setCandidate('');setError('');setNotice('')}}>{missionIds.map(id=><option key={id} value={id}>{missions[id].label}</option>)}</select></label>
   <div className="role-roster"><h2>{missions[mission].label}</h2><p>{missions[mission].description}</p>
   <h3>Titulaires désignés ({holders.length})</h3>
   {holders.map(u=><div className="role-holder" key={u.id}><PersonAvatar id={u.photo_updated_at?u.id:undefined} version={u.photo_updated_at} name={u.display_name} size={32}/><span data-no-translate>{u.display_name}<small>{u.email}</small>{u.disabled_at&&<small>Compte désactivé</small>}</span><button type="button" className="outline" disabled={busy} aria-label={'Retirer le rôle à '+u.display_name} onClick={()=>toggleMission(u,mission)}>Retirer</button></div>)}
   {!holders.length&&<p>Aucun titulaire désigné.</p>}{mission==='epi_manager'&&<p>Les administrateurs globaux disposent également de la gestion EPI.</p>}
   <div className="role-grant"><SearchSelect label="Ajouter un titulaire" placeholder="Rechercher un membre éligible…" disabled={busy||!eligible.length} value={candidate} options={eligible.map(u=>({id:u.id,name:u.display_name+(u.email?' · '+u.email:'')}))} onChange={setCandidate}/>
   <button type="button" className="primary" disabled={busy||!eligible.some(u=>u.id===candidate)} onClick={()=>{const u=eligible.find(u=>u.id===candidate);if(u)toggleMission(u,mission)}}>Attribuer le rôle</button></div>
   {!eligible.length&&<small>Aucun autre membre éligible à ce rôle.</small>}</div></section>:<><div className="members-kpis"><button className="members-kpi-all" aria-pressed={!activeFilters} onClick={clearFilters}><UsersRound size={19}/><span><strong>{data.users.length}</strong>Personnes</span></button><button className="members-kpi-admin" aria-pressed={roleFilter==='admin'} onClick={()=>{setRoleFilter('admin');setAttention('');setTeamFilter('')}}><ShieldCheck size={19}/><span><strong>{data.users.filter(u=>u.role==='admin').length}</strong>Administrateurs globaux</span></button><button className="members-kpi-team" aria-pressed={attention==='unassigned'} onClick={()=>{setRoleFilter('');setAttention('unassigned');setTeamFilter('')}}><Building2 size={19}/><span><strong>{data.users.filter(u=>u.role!=='admin'&&!data.members.some(m=>m.user_id===u.id)).length}</strong>Sans service attribué</span></button><button className="members-kpi-mail" aria-pressed={attention==='email'} onClick={()=>{setRoleFilter('');setAttention('email');setTeamFilter('')}}><Mail size={19}/><span><strong>{data.users.filter(u=>!u.email).length}</strong>Adresses à compléter</span></button></div>
  <div className="members-toolbar"><label className="members-search"><Search size={18}/><input aria-label="Rechercher parmi tous les membres" placeholder="Rechercher un nom, e-mail, service…" value={query} onChange={e=>setQuery(e.target.value)}/></label><div className="members-filters"><SlidersHorizontal size={17} aria-hidden="true"/><label>Rôle global<select value={roleFilter} onChange={e=>setRoleFilter(e.target.value)}><option value="">Tous les rôles</option>{Object.entries(roleNames).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label><label>Service<select value={teamFilter} onChange={e=>setTeamFilter(e.target.value)}><option value="">Tous les services</option>{data.teams.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label><label>Statut du compte<select value={accountFilter} onChange={e=>setAccountFilter(e.target.value as AccountFilter)}>
   <option value="">Tous les statuts</option><option value="active">Actifs</option><option value="disabled">Désactivés</option>
  </select></label><label>À vérifier<select value={attention} onChange={e=>setAttention(e.target.value)}><option value="">Tous les comptes</option><option value="email">Sans adresse e-mail</option><option value="unassigned">Sans service attribué</option><option value="password">Mot de passe initial</option></select></label>{activeFilters&&<button type="button" className="text-link" onClick={clearFilters}>Effacer les filtres</button>}</div></div>
  <div className="members-register"><div className="members-register-title"><strong>Annuaire des membres</strong><small aria-live="polite">{loading?'Actualisation…':visible.length+' personne(s)'}</small></div><div className="members-table-scroll"><table><thead><tr><th>Personne</th><th>Rôle global</th><th>Services</th><th>Compte</th><th><span className="sr-only">Gestion</span></th></tr></thead><tbody>{list.rows.map(u=>{const links=data.members.filter(m=>m.user_id===u.id);return <tr key={u.id}><td><button className="member-identity" onClick={()=>openUser(u)}><span className="member-monogram member-photo"><PersonAvatar id={u.photo_updated_at?u.id:undefined} version={u.photo_updated_at} name={u.display_name} size={39}/></span><span><strong data-no-translate>{u.display_name}{u.id===account.id?' · Vous':''}</strong><small data-no-translate>{u.email||'Adresse e-mail à renseigner'}</small></span></button></td><td data-label="Rôle global"><span className={'member-role role-'+u.role}>{u.role==='admin'&&<ShieldCheck size={13}/>} {roleNames[u.role]}</span>{!!u.epi_manager&&<span className="member-epi-badge"><HardHat size={13}/> Gestionnaire EPI</span>}</td><td data-label="Services"><div className="member-team-tags">{u.role==='admin'?<span className="member-all-services">Tous les services</span>:links.length?links.slice(0,3).map(m=><span key={m.team_id} title={levelNames[m.level]}><TeamMark id={m.team_id} name={data.teams.find(t=>t.id===m.team_id)?.name||m.team_id}/></span>):<small>Aucun service attribué</small>}{u.role!=='admin'&&links.length>3&&<small>+{links.length-3}</small>}</div></td><td data-label="Compte"><AccountStatus user={u}/>{!u.disabled_at&&!u.email&&<small className="member-warning">Adresse e-mail manquante</small>}</td><td><button className="outline" onClick={()=>openUser(u)}>Gérer <ArrowUpRight size={14}/></button></td></tr>})}</tbody></table></div>{!visible.length&&<div className="members-empty"><Search size={22}/><strong>Aucun résultat</strong><span>Essayez une autre recherche ou retirez un filtre.</span>{activeFilters&&<button className="outline" onClick={clearFilters}>Afficher tous les membres</button>}</div>}<ListPagination page={list.page} pages={list.pages} total={visible.length} onChange={list.setPage}/></div>
  <p className="members-footnote"><ShieldCheck size={15}/> Les administrateurs globaux accèdent à tous les services. Les autres accès dépendent des affectations et de la confidentialité de chaque service.</p><p className="members-footnote">Vérification e-mail : {data.emailSecurity.required?'obligatoire':'non activée'} · Messagerie {data.emailSecurity.configured?'configurée':'à configurer'}.</p></>}</>}
  {!data&&loading&&<p role="status">Chargement de tous les membres…</p>}{!data&&!loading&&<button className="outline" onClick={()=>void load()}>Réessayer</button>}
  <Dialog open={!!user} onOpenChange={open=>{if(!open&&!busy){setSelected('');setAdminPassword('');setError('')}}}><DialogContent className="member-detail-dialog"><DialogTitle>Gérer un membre</DialogTitle><DialogDescription>Compte et accès de cette personne.</DialogDescription>{user&&data&&<><div className="member-detail-identity"><span className="member-monogram member-photo"><PersonAvatar id={user.photo_updated_at?user.id:undefined} version={user.photo_updated_at} name={user.display_name} size={45}/></span><div><strong data-no-translate>{user.display_name}</strong><small data-no-translate>{user.email||'Adresse e-mail à renseigner'}</small></div><span className={'member-role role-'+user.role}>{roleNames[user.role]}</span></div>
  <div className="member-account-bar">
   <div><AccountStatus user={user}/>{user.disabled_at&&<small>Depuis le {accountDate.format(new Date(user.disabled_at))}</small>}</div>
   {user.id!==account.id&&<button type="button" className={'outline member-account-toggle'+(user.disabled_at?'':' is-disable-action')}
    disabled={busy} onClick={()=>toggleAccountStatus(user)}>
    {user.disabled_at?<><UserRoundCheck size={16}/> Réactiver le compte</>:<><UserRoundX size={16}/> Désactiver le compte</>}
   </button>}
  </div>
  <div className="member-photo-controls"><div><button type="button" className="outline" disabled={busy} onClick={()=>photoInput.current?.click()}><Camera size={16}/>{user.photo_updated_at?'Remplacer la photo':'Ajouter une photo'}</button>{user.photo_updated_at&&<button type="button" className="outline" disabled={busy} onClick={()=>{if(window.confirm('Supprimer la photo de '+user.display_name+' ?'))void changeMemberPhoto(undefined,true)}}><Trash2 size={15}/> Supprimer</button>}<input ref={photoInput} type="file" hidden accept="image/jpeg,image/png,image/webp" aria-label={'Photo de '+user.display_name} disabled={busy} onChange={e=>{const file=e.target.files?.[0];e.target.value='';void changeMemberPhoto(file)}}/></div><small>JPEG, PNG ou WebP · 12 Mo maximum · cadrage carré automatique</small>{busy&&<small role="status">Enregistrement en cours…</small>}</div><nav className="member-detail-tabs" aria-label="Rubriques du membre"><button type="button" aria-current={detailTab==='roles'?'page':undefined} onClick={()=>{setDetailTab('roles');setError('')}}><ShieldCheck size={16}/> Rôles</button><button type="button" aria-current={detailTab==='services'?'page':undefined} onClick={()=>{setDetailTab('services');setError('')}}><Building2 size={16}/> Services</button><button type="button" aria-current={detailTab==='identity'?'page':undefined} onClick={()=>{setDetailTab('identity');setError('')}}><UserRound size={16}/> Identité et rôle</button><button type="button" aria-current={detailTab==='security'?'page':undefined} onClick={()=>{setDetailTab('security');setError('')}}><KeyRound size={16}/> Sécurité</button></nav><div className="member-detail-content">{error&&<p className="error" role="alert">{error}</p>}{notice&&<p className="success" role="status">{notice}</p>}
  {detailTab==='identity'&&<section className="member-detail-section"><h3>Identité et rôle global</h3><p>Compte créé le {new Date(user.created_at).toLocaleDateString('fr-FR')}.</p><form onSubmit={async e=>{e.preventDefault();await save('/api/users',{action:'name',id:user.id,displayName:name,expectedName:user.display_name})}}><label>Nom complet<input value={name} onChange={e=>setName(e.target.value)} minLength={2} maxLength={100} required disabled={busy}/></label><button className="outline" disabled={busy||name.trim()===user.display_name}>Enregistrer le nom</button></form><label>Rôle global<select value={user.role} disabled={busy||user.id===account.id} onChange={e=>setPending({path:'/api/users',body:{action:'role',id:user.id,role:e.target.value,expectedRole:user.role},description:user.display_name+' : '+roleNames[e.target.value as Account['role']]+'. Ses sessions seront fermées. Un administrateur global accède à tous les services, y compris les RH.'})}>{Object.entries(roleNames).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label><p>{user.id===account.id?'Vous conservez vos propres droits administrateur.':'Le rôle global fixe le plafond des autorisations dans les services.'}</p></section>}
  {detailTab==='security'&&<section className="member-detail-section"><h3>Adresse e-mail et sécurité</h3><form onSubmit={async e=>{e.preventDefault();if(await save('/api/users',{action:'email',id:user.id,email,currentPassword:adminPassword},user.id===account.id))setAdminPassword('')}}><label>Adresse e-mail de connexion<input type="email" value={email} onChange={e=>setEmail(e.target.value)} maxLength={254} required disabled={busy}/></label><label>Votre mot de passe administrateur<input type="password" autoComplete="current-password" value={adminPassword} onChange={e=>setAdminPassword(e.target.value)} maxLength={256} required disabled={busy}/></label><button className="outline" disabled={busy||email.trim().toLowerCase()===(user.email||'').toLowerCase()}>Enregistrer l’adresse</button></form><p>Changer l’adresse ferme les sessions et invalide les codes en cours.</p><button className="outline" disabled={busy} onClick={()=>setPending({path:'/api/users',body:{action:'revoke-sessions',id:user.id},description:'Fermer toutes les sessions de '+user.display_name+' et invalider ses codes en cours ? Le compte et les données seront conservés.',selfLogout:user.id===account.id})}><KeyRound size={15}/> Fermer les sessions</button></section>}
  {detailTab==='roles'&&<section className="member-detail-section"><h3>Rôles fonctionnels</h3><div className="member-functional-roles">{missionIds.map(id=>{
    const assigned=holdsMission(user,id),restriction=missionRestriction(user,id);
    return <div key={id} className={'member-function-role'+(assigned?' is-assigned':'')}><div><strong>{assigned&&<CheckCircle2 size={16}/>} {missions[id].label}</strong><p>{missions[id].description}</p><small>{assigned?(user.disabled_at?'Attribué · compte désactivé':'Attribué'):restriction||'Disponible'}</small></div>
    <button className={assigned?'outline':'primary'} type="button" disabled={busy||!!restriction&&!assigned} aria-label={(assigned?'Retirer':'Attribuer')+' le rôle '+missions[id].label} onClick={()=>toggleMission(user,id)}>{assigned?'Retirer':'Attribuer'}</button></div>})}</div></section>}
  {detailTab==='services'&&<section className="member-detail-section"><h3>Accès aux services</h3>{user.role==='admin'?<p className="member-inherited-note"><CheckCircle2 size={17}/> Administrateur global : accès à tous les services, y compris les RH. La validation des urgences reste soumise au rôle Validateur HSEE ci-dessus.</p>:<><p className="member-level-help">Consultation : lire · Utilisateur : renseigner · Coordinateur : organiser · Administrateur d’équipe : gérer les membres.</p>{user.role==='reader'&&<p className="member-inherited-note"><AlertCircle size={17}/> Le rôle global Lecteur limite ce compte à la consultation, même si une ancienne affectation indique un niveau supérieur.</p>}<label className="members-search"><Search size={16}/><input aria-label="Rechercher un service pour ce membre" placeholder="Rechercher un service…" value={serviceSearch} onChange={e=>setServiceSearch(e.target.value)}/></label><div className="member-services-list">{data.teams.filter(t=>normalize(t.name).includes(normalize(serviceSearch))).map(t=>{const current=data.members.find(m=>m.user_id===user.id&&m.team_id===t.id)?.level||'none',closed=restricted(t);return <div key={t.id}><div><TeamMark id={t.id} name={t.name}/><small>{closed?'Réservé aux membres désignés':'Service ouvert · accès hérité possible'}</small></div><select aria-label={'Accès de '+user.display_name+' à '+t.name} value={current} disabled={busy} onChange={e=>setPending({path:'/api/team-access',body:{action:'member',teamId:t.id,userId:user.id,level:e.target.value,expectedLevel:current},description:user.display_name+' · '+t.name+' : '+levelNames[e.target.value]+'. '+(!closed&&e.target.value==='none'?'Le service étant ouvert, retirer l’affectation ne supprime pas l’accès hérité.':'Les droits seront appliqués immédiatement.')})}>{Object.entries(levelNames).map(([id,label])=><option key={id} value={id} disabled={user.role==='reader'&&!['none','viewer'].includes(id)}>{id==='none'?(closed?'Non membre · aucun accès':'Non membre · accès hérité'):label}</option>)}</select></div>})}{!data.teams.some(t=>normalize(t.name).includes(normalize(serviceSearch)))&&<p>Aucun service ne correspond à cette recherche.</p>}</div></>}</section>}</div></>}</DialogContent></Dialog>
  <Dialog open={createOpen} onOpenChange={open=>{if(!busy){setCreateOpen(open);if(!open)setDraft(blank)}}}><DialogContent className="member-create-dialog"><DialogTitle>Ajouter une personne</DialogTitle><DialogDescription>Son adresse e-mail sera son identifiant de connexion.</DialogDescription><form className="member-create-form" onSubmit={async e=>{e.preventDefault();const result=await save('/api/users',{action:'create',...draft});if(result?.id){setDraft(blank);setCreateOpen(false);setDetailTab('services');setSelected(result.id)}}}><label>Nom complet<input required minLength={2} maxLength={100} value={draft.displayName} onChange={e=>setDraft({...draft,displayName:e.target.value})} disabled={busy}/></label><label>Adresse e-mail<input type="email" autoComplete="email" required maxLength={254} value={draft.email} onChange={e=>setDraft({...draft,email:e.target.value})} disabled={busy}/></label><label>Mot de passe initial<input type="password" autoComplete="new-password" required minLength={12} maxLength={256} value={draft.password} onChange={e=>setDraft({...draft,password:e.target.value})} disabled={busy}/></label><label>Rôle global<select value={draft.role} onChange={e=>setDraft({...draft,role:e.target.value})} disabled={busy}>{Object.entries(roleNames).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label><p>Après la création, attribuez les services depuis la fiche. Le mot de passe initial devra être changé à la première connexion.</p>{error&&<p role="alert" className="error">{error}</p>}<button className="primary" disabled={busy}>{busy?'Création…':'Créer et attribuer les services'}</button></form></DialogContent></Dialog>
  <ConfirmDialog open={!!pending} onCancel={()=>setPending(null)} onConfirm={()=>{if(pending)void save(pending.path,pending.body,!!pending.selfLogout);setPending(null)}} title={pending?.title||'Confirmer la modification'} description={pending?.description} confirmLabel={pending?.confirmLabel||'Appliquer'}/>
 </section>;
}
