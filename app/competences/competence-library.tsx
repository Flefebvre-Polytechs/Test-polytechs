'use client';

import {useState,type ReactNode} from 'react';
import {BookOpen,Check,ChevronDown,ChevronRight,Folder,FolderPlus,Layers3,Pencil,Plus,Search} from 'lucide-react';
import {labelKey} from '@/lib/hub';
import {competenceFamilyTrail,type CompetenceFamily,type CompetenceLibrarySkill,type CompetenceSkill} from '@/lib/competences';

export function CompetenceLibrary({families,library,assigned,service,canEdit,selected,onSelect,onNewFamily,
  onEditFamily,onNewSkill,onAdd,onView}:{
  families:CompetenceFamily[];
  library:CompetenceLibrarySkill[];
  assigned:CompetenceSkill[];
  service:string;
  canEdit:boolean;
  selected:string|null;
  onSelect:(id:string|null)=>void;
  onNewFamily:(parentId:string|null)=>void;
  onEditFamily:(family:CompetenceFamily)=>void;
  onNewSkill:(familyId:string|null)=>void;
  onAdd:(skill:CompetenceLibrarySkill)=>void;
  onView:(skill:CompetenceLibrarySkill)=>void;
}) {
  const [query,setQuery]=useState('');
  const [scope,setScope]=useState<'all'|'available'|'included'>('all');
  const [collapsed,setCollapsed]=useState<Set<string>>(new Set());
  const familyById = new Map(families.map(family=>[family.id,family]));
  const current = selected ? familyById.get(selected) : undefined;
  const selectedTrail = competenceFamilyTrail(familyById,current?.id??null);
  const included = new Set(assigned.map(skill=>skill.id));
  const byParent = new Map<string|null,CompetenceFamily[]>();
  const counts = new Map<string,number>();
  const term = labelKey(query);
  for(const family of families) {
    const siblings = byParent.get(family.parentId)??[];
    siblings.push(family);
    byParent.set(family.parentId,siblings);
  }
  const visible = library.filter(skill=>{
    const trail = competenceFamilyTrail(familyById,skill.familyId);
    for(const id of trail)counts.set(id,(counts.get(id)??0)+1);
    if(current&&!trail.has(current.id))return false;
    if(scope==='available'&&included.has(skill.id)||scope==='included'&&!included.has(skill.id))return false;
    return !term||labelKey(skill.name+' '+skill.family).includes(term);
  });

  function chooseFamily(id:string|null) {
    onSelect(id);
    setQuery('');
    setScope('all');
  }

  function renderBranch(family:CompetenceFamily,depth:number):ReactNode {
    const children = byParent.get(family.id)??[];
    const hasChildren = children.length>0;
    const open = !collapsed.has(family.id)||selectedTrail.has(family.id)&&family.id!==current?.id;
    const listId = 'skills-branch-'+family.id;
    return (
      <li key={family.id}>
        <div className="skills-family-line" style={{paddingInlineStart:Math.min(depth,4)*10}}>
          {hasChildren?<button type="button" className="skills-family-disclosure" aria-controls={listId}
            aria-expanded={open} aria-label={(open?'Replier ':'Déplier ')+family.name} onClick={()=>{
              if(open&&selectedTrail.has(family.id)&&family.id!==current?.id)chooseFamily(family.id);
              setCollapsed(previous=>{
                const next = new Set(previous);
                if(open)next.add(family.id);
                else next.delete(family.id);
                return next;
              });
            }}>
            {open?<ChevronDown size={16} aria-hidden="true"/>:<ChevronRight size={16} aria-hidden="true"/>}
          </button>:<span className="skills-family-glyph"><Folder size={16} aria-hidden="true"/></span>}
          <button type="button" className="skills-family-choice" aria-pressed={current?.id===family.id} onClick={()=>chooseFamily(family.id)}>
            <span>{family.name}</span><small aria-hidden="true">{counts.get(family.id)??0}</small>
          </button>
        </div>
        {hasChildren&&<ul className="skills-family-tree" id={listId} hidden={!open}>{open&&children.map(child=>renderBranch(child,depth+1))}</ul>}
      </li>
    );
  }

  return (
    <section className="skills-library" aria-labelledby="library-title">
      <header className="skills-library-heading">
        <div>
          <h2 id="library-title">Bibliothèque commune</h2>
          <p>Compétences partagées entre les services. Matrice sélectionnée · <strong>{service}</strong></p>
        </div>
        <button type="button" className="skills-button primary" onClick={()=>onNewFamily(null)}>
          <FolderPlus size={17} aria-hidden="true"/> Nouvelle famille
        </button>
      </header>
      <div className="skills-library-layout">
        <details className="skills-panel skills-family-sidebar" open>
          <summary>Familles de compétences</summary>
          <nav aria-label="Arborescence des familles">
            <ul className="skills-family-tree">
              <li><div className="skills-family-line">
                <span className="skills-family-glyph"><Layers3 size={16} aria-hidden="true"/></span>
                <button type="button" className="skills-family-choice" aria-pressed={!current} onClick={()=>chooseFamily(null)}>
                  <span>Toutes les compétences</span><small aria-hidden="true">{library.length}</small>
                </button>
              </div></li>
              {(byParent.get(null)??[]).map(family=>renderBranch(family,0))}
            </ul>
          </nav>
        </details>
        <section className="skills-panel skills-catalogue" aria-labelledby="skills-catalogue-title">
          <header className="skills-catalogue-header">
            {current?.parentId&&<p className="skills-library-path">{familyById.get(current.parentId)?.path}</p>}
            <div className="skills-catalogue-title">
              <h3 id="skills-catalogue-title">{current?.name??'Toutes les compétences'}</h3>
              <div className="skills-catalogue-actions">
                {current&&canEdit&&<button type="button" className="skills-button" onClick={()=>onEditFamily(current)}>
                  <Pencil size={15} aria-hidden="true"/> Modifier la famille
                </button>}
                {current&&<button type="button" className="skills-button" onClick={()=>onNewFamily(current.id)}>
                  <FolderPlus size={16} aria-hidden="true"/> Ajouter une sous-famille
                </button>}
                {!!families.length&&<button type="button" className="skills-button primary" onClick={()=>onNewSkill(current?.id??null)}>
                  <Plus size={17} aria-hidden="true"/> Créer une compétence
                </button>}
              </div>
            </div>
          </header>
          <div className="skills-filters skills-library-filters">
            <label className="skills-searchbox"><Search size={17} aria-hidden="true"/>
              <span className="sr-only">Rechercher dans la bibliothèque</span>
              <input type="search" value={query} onChange={event=>setQuery(event.target.value)} placeholder="Compétence ou famille…"/>
            </label>
            <select aria-label="Filtrer les compétences de la bibliothèque" value={scope} onChange={event=>{
              setScope(event.target.value as typeof scope);
            }}>
              <option value="all">Toutes les compétences</option>
              <option value="available">À ajouter à la matrice</option>
              <option value="included">Dans la matrice</option>
            </select>
          </div>
          {visible.length?<ul className="skills-library-list">
            {visible.map(skill=><li key={skill.id}>
              <button type="button" className="skills-library-item" onClick={()=>onView(skill)} aria-label={'Voir les personnes formées pour '+skill.name}>
                <span className="skills-library-glyph"><BookOpen size={16} aria-hidden="true"/></span>
                <span><strong>{skill.name}</strong><small>{skill.family}</small></span>
                <ChevronRight className="skills-library-arrow" size={16} aria-hidden="true"/>
              </button>
              {included.has(skill.id)?<span className="skills-library-included"><Check size={15} aria-hidden="true"/> Dans la matrice</span>
                :<button type="button" className="skills-button" onClick={()=>onAdd(skill)} aria-label={'Ajouter '+skill.name+' à la matrice'}>
                  <Plus size={16} aria-hidden="true"/> Ajouter
                </button>}
            </li>)}
          </ul>:<div className="skills-empty">
            <BookOpen size={25} aria-hidden="true"/>
            <h4>{term||scope!=='all'?'Aucun résultat':current?'Aucune compétence dans cette branche':'La bibliothèque est vide'}</h4>
            {term||scope!=='all'?<button type="button" className="skills-button" onClick={()=>{setQuery('');setScope('all')}}>Effacer les filtres</button>
              :<p>{families.length?'Créez une compétence pour la partager avec les services.':'Créez une famille pour y classer vos compétences.'}</p>}
          </div>}
        </section>
      </div>
    </section>
  );
}
