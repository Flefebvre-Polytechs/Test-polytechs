'use client';

import {useEffect,useState} from 'react';
import {BookOpen,Grid3X3,Plus,RefreshCw,UsersRound} from 'lucide-react';
import {AccountGate} from '@/components/account-gate';
import {HubFrame,useServiceFilter} from '@/components/hub-layout';
import {hubRequest} from '@/lib/hub-request';
import type {
  CompetenceAssessment,CompetenceFamily,CompetenceLibrarySkill,CompetenceMatrix,CompetencePerson,CompetenceSkill,
} from '@/lib/competences';
import {
  AssessmentDialog,CompetenceFamilyDialog,CompetenceProfileDialog,LibrarySkillDialog,RosterDialog,
  SkillPeopleDialog,TeamSkillDialog,TransferPersonDialog,type SaveCompetence,
} from './competence-dialogs';
import {CompetenceLibrary} from './competence-library';
import {SkillsMatrix} from './competence-matrix';
import './style.css';

type Editor =
  | {kind:'family';family?:CompetenceFamily;parentId:string|null}
  | {kind:'library-skill';skill?:CompetenceLibrarySkill;familyId?:string|null}
  | {kind:'skill-people';skill:CompetenceLibrarySkill}
  | {kind:'team-skill';skill:CompetenceLibrarySkill;assignment?:CompetenceSkill}
  | {kind:'assessment';skill:CompetenceSkill;person:CompetencePerson;assessment?:CompetenceAssessment}
  | {kind:'roster'}
  | {kind:'profile';person:Pick<CompetencePerson,'id'|'name'>;teamId?:string;fromRoster?:boolean;fromSkill?:CompetenceLibrarySkill}
  | {kind:'transfer';person:CompetencePerson};

function ServiceCompetences() {
  const [requestedTeam,chooseTeam]=useServiceFilter();
  const [data,setData]=useState<CompetenceMatrix|null>(null);
  const [error,setError]=useState(''),[attempt,setAttempt]=useState(0),[notice,setNotice]=useState('');
  const [view,setView]=useState<'matrix'|'library'>('matrix');
  const [selectedFamily,setSelectedFamily]=useState<string|null>(null);
  const [editor,setEditor]=useState<Editor|null>(null);
  const [rosterChanged,setRosterChanged]=useState(false);

  useEffect(()=>{
    let current=true;
    const path='/api/competences'+(requestedTeam?'?team='+encodeURIComponent(requestedTeam):'');
    hubRequest(path).then((next:CompetenceMatrix)=>{
      if(current){setData(next);setError('')}
    }).catch(e=>{if(current){setData(null);setError(e.message)}});
    return ()=>{current=false};
  },[requestedTeam,attempt]);

  function refresh() {
    setError('');setData(null);setAttempt(value=>value+1);
  }

  const matrix=data&&(!requestedTeam||data.teamId===requestedTeam)?data:null;
  const service=matrix?.teams.find(team=>team.id===matrix.teamId)?.name??'';
  const save:SaveCompetence=async body=>hubRequest('/api/competences',{...body,teamId:matrix?.teamId});

  function close() {
    setEditor(null);
    if(!rosterChanged)return;
    setRosterChanged(false);
    setAttempt(value=>value+1);
  }

  function reloadAfterSave(message:string) {
    setEditor(null);setRosterChanged(false);setNotice(message);setAttempt(value=>value+1);
  }

  return (
    <section className="skills-page" aria-labelledby="skills-title">
      <header className="skills-cover">
        <span className="skills-cover-icon"><Grid3X3 size={26} aria-hidden="true"/></span>
        <div><h1 id="skills-title">Compétences &amp; polyvalence</h1>
          <p>Évaluez votre équipe et retrouvez les personnes formées pour chaque compétence.</p></div>
        {matrix&&<label className="skills-team-selector">Service de la matrice
          <select value={matrix.teamId} onChange={event=>{
            setData(null);setError('');setNotice('');chooseTeam(event.target.value);
          }}>
            {matrix.teams.map(team=><option key={team.id} value={team.id}>{team.name}</option>)}
          </select>
        </label>}
      </header>
      {!matrix&&!error&&<p className="skills-panel skills-loading" role="status">Chargement de la matrice…</p>}
      {error&&<div className="skills-panel skills-loading" role="alert">
        <p>{error}</p><button type="button" className="skills-button" onClick={refresh}><RefreshCw size={15}/> Réessayer</button>
        {requestedTeam&&<button type="button" className="skills-button" onClick={()=>{setError('');chooseTeam('')}}>Revenir à mes services</button>}
      </div>}
      {matrix&&(
        <>
          <div className="skills-toolbar">
            <nav className="skills-tabs" aria-label="Vues des compétences">
              <button type="button" aria-pressed={view==='matrix'} onClick={()=>setView('matrix')}><Grid3X3 size={17}/> Matrice</button>
              <button type="button" aria-pressed={view==='library'} onClick={()=>setView('library')}><BookOpen size={17}/> Bibliothèque</button>
            </nav>
            {view==='matrix'&&<div className="skills-toolbar-actions">
              <button type="button" className="skills-button" onClick={()=>setEditor({kind:'roster'})}><UsersRound size={17}/> Gérer l’effectif</button>
              <button type="button" className="skills-button primary" onClick={()=>setView('library')}><Plus size={18}/> Ajouter une compétence</button>
            </div>}
          </div>
          {notice&&<p className="skills-notice" role="status">{notice}</p>}
          {view==='matrix'?(
            <SkillsMatrix key={matrix.teamId} matrix={matrix}
              editSkill={skill=>setEditor({kind:'team-skill',skill,assignment:skill})}
              viewPerson={person=>setEditor({kind:'profile',person})}
              assess={(skill,person,assessment)=>setEditor({kind:'assessment',skill,person,assessment})}
              viewSkill={skill=>setEditor({kind:'skill-people',skill})}/>
          ):<CompetenceLibrary key={matrix.teamId+'-'+attempt} families={matrix.families} library={matrix.library} assigned={matrix.skills}
            service={service} canEdit={matrix.canEditLibrary} selected={selectedFamily} onSelect={setSelectedFamily}
            onNewFamily={parentId=>setEditor({kind:'family',parentId})}
            onEditFamily={family=>setEditor({kind:'family',family,parentId:family.parentId})}
            onNewSkill={familyId=>setEditor({kind:'library-skill',familyId})}
            onAdd={skill=>setEditor({kind:'team-skill',skill})} onView={skill=>setEditor({kind:'skill-people',skill})}/>}
          {editor?.kind==='family'&&<CompetenceFamilyDialog family={editor.family} parentId={editor.parentId} families={matrix.families}
            save={save} close={close} onSaved={id=>{
              setSelectedFamily(id);
              reloadAfterSave(editor.family?'Famille mise à jour.':'Famille créée.');
            }}/>}
          {editor?.kind==='library-skill'&&<LibrarySkillDialog skill={editor.skill} service={service} familyId={editor.familyId}
            families={matrix.families} save={save} close={()=>editor.skill?setEditor({kind:'skill-people',skill:editor.skill}):close()}
            onSaved={(included,familyId)=>{
              setSelectedFamily(familyId);
              reloadAfterSave(included?'Compétence créée et ajoutée à la matrice.':'Bibliothèque mise à jour.');
            }}/>}
          {editor?.kind==='skill-people'&&<SkillPeopleDialog key={editor.skill.id} skill={editor.skill} close={close}
            onEdit={matrix.canEditLibrary?()=>setEditor({kind:'library-skill',skill:editor.skill}):undefined}
            onView={person=>setEditor({kind:'profile',person,fromSkill:editor.skill,
              teamId:person.teams.find(team=>team.id===matrix.teamId)?.id??person.teams[0].id})}/>}
          {editor?.kind==='team-skill'&&<TeamSkillDialog skill={editor.skill} assignment={editor.assignment} service={service}
            save={save} close={close} onSaved={removed=>reloadAfterSave(removed?'Compétence retirée de la matrice.'
              :editor.assignment?'Cible d’autonomie mise à jour.':'Compétence ajoutée à la matrice.')}/>}
          {editor?.kind==='assessment'&&<AssessmentDialog skill={editor.skill} person={editor.person} assessment={editor.assessment}
            save={save} close={close} onSaved={assessment=>{
              setData(current=>current?{...current,assessments:[
                ...current.assessments.filter(item=>item.skillId!==assessment.skillId||item.personId!==assessment.personId),assessment,
              ]}:current);
              setNotice(assessment.level?'Évaluation enregistrée.':'Évaluation retirée.');close();
            }}/>}
          {editor?.kind==='roster'&&<RosterDialog people={matrix.people} save={save} close={close}
            onView={person=>setEditor({kind:'profile',person,fromRoster:true})}
            onTransfer={matrix.teams.length>1?person=>setEditor({kind:'transfer',person}):undefined} onSaved={person=>{
            setData(current=>current?{...current,people:[...current.people.filter(item=>item.id!==person.id),person]
              .sort((a,b)=>b.active-a.active||a.name.localeCompare(b.name,'fr'))}:current);
            setRosterChanged(true);setNotice('Effectif mis à jour.');
          }}/>}
          {editor?.kind==='profile'&&<CompetenceProfileDialog person={editor.person} teamId={editor.teamId??matrix.teamId}
            backToSkill={Boolean(editor.fromSkill)} close={()=>{
              if(editor.fromSkill)setEditor({kind:'skill-people',skill:editor.fromSkill});
              else if(editor.fromRoster)setEditor({kind:'roster'});
              else close();
            }}/>}
          {editor?.kind==='transfer'&&<TransferPersonDialog person={editor.person} teams={matrix.teams.filter(team=>team.id!==matrix.teamId)}
            save={save} close={()=>setEditor({kind:'roster'})} onSaved={()=>reloadAfterSave('Collaborateur transféré avec ses évaluations.')}/>}
        </>
      )}
    </section>
  );
}

export default function CompetencesPage() {
  return <AccountGate>{()=>(
    <HubFrame active="Compétences" className="skills-workspace"><ServiceCompetences/></HubFrame>
  )}</AccountGate>;
}
