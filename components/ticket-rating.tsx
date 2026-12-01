'use client';

import {ChevronDown,Gauge} from 'lucide-react';
import {
 blankTicketRating,ratingLevels,ticketExposureScale,ticketImpactScales,ticketImpactTargets,ticketRatingSummary,type TicketRating,
} from '@/lib/ticket-rating';

export function TicketRatingBadge({rating}:{rating?:TicketRating}){
 const {priority,score}=ticketRatingSummary(rating);
 return score===null?null:<span className="ticket-rating-badge" data-priority={priority} aria-label={`Priorité ${priority}, score ${score} sur 25`}>
  {priority} · {score}/25
 </span>;
}

export function TicketRatingPanel({rating,disabled,onChange}:{
 rating?:TicketRating;disabled:boolean;onChange:(rating?:TicketRating)=>void;
}){
 const draft=rating??blankTicketRating();
 const summary=ticketRatingSummary(rating);
 const exposure=draft.exposure?ticketExposureScale[draft.exposure-1]:undefined;
 function patch(value:Partial<TicketRating>){onChange({...draft,...value});}
 return <details className="ticket-rating-panel">
  <summary>
   <Gauge size={17} aria-hidden="true"/>
   <strong>{summary.score===null&&!disabled?'Coter le ticket':'Cotation du ticket'}</strong>
   <span className="ticket-rating-overview"><TicketRatingBadge rating={rating}/><ChevronDown size={16} aria-hidden="true"/></span>
  </summary>
  <fieldset disabled={disabled} className="ticket-rating-fields">
   <legend className="sr-only">Cotation P22 · indice D</legend>
   <div className="ticket-rating-step">
    <h3>1 · Gravité</h3>
    <p>Choisissez la pire conséquence réaliste pour chaque cible concernée.</p>
    <div className="ticket-rating-grid">{ticketImpactTargets.map(key=>{
     const {label,levels}=ticketImpactScales[key];
     const current=draft.impacts[key];
     return <div key={key}>
      <label>{label}<select value={current??''} onChange={event=>{
       const impacts={...draft.impacts};
       if(event.target.value)impacts[key]=Number(event.target.value);
       else delete impacts[key];
       patch({impacts});
      }}>
       <option value="">Non retenue</option>
       {ratingLevels.map(level=><option key={level} value={level}>{level} · {levels[level-1]}</option>)}
      </select></label>
      {current&&<small>{levels[current-1]}</small>}
     </div>;
    })}</div>
    {!summary.multiple&&summary.mainTargets.length>1&&<label>Cible majeure
     <select value={summary.chosen} onChange={event=>patch({majorTarget:event.target.value as TicketRating['majorTarget']})}>
      {summary.mainTargets.map(key=><option key={key} value={key}>{ticketImpactScales[key].label}</option>)}
     </select>
    </label>}
    <p>Deux cibles ou plus à 3 ou davantage ajoutent 1 point, avec un maximum de 5.</p>
   </div>
   <div className="ticket-rating-step">
    <h3>2 · Exposition</h3>
    <label>Niveau d’exposition<select value={draft.exposure??''} onChange={event=>patch({exposure:event.target.value?Number(event.target.value):null})}>
     <option value="">Choisir un niveau</option>
     {ratingLevels.map(level=><option key={level} value={level}>{level} · {ticketExposureScale[level-1].label}</option>)}
    </select></label>
    <p>{exposure?.hint??'Tenez compte de la fréquence, de la durée et du nombre de personnes exposées.'}</p>
   </div>
   <div className="ticket-rating-step">
    <h3>3 · Moyens estimés</h3>
    <div className="ticket-rating-grid">
     <label>Temps de travail (h)<input type="number" min="0" step="any" value={draft.hours??''} onChange={event=>patch({hours:event.target.value?Number(event.target.value):null})}/></label>
     <label>Coût technique (€)<input type="number" min="0" step="any" value={draft.cost??''} onChange={event=>patch({cost:event.target.value?Number(event.target.value):null})}/></label>
    </div>
    <label>Justification (facultative)<textarea rows={2} maxLength={2000} value={draft.note} onChange={event=>patch({note:event.target.value})}/></label>
   </div>
   <div className="ticket-rating-result" aria-live="polite">
    <div><strong>G {summary.gravity??'—'} × E {summary.exposure??'—'}{summary.score!==null?' = '+summary.score:''}</strong>
     {summary.target&&<span>Cible majeure · {summary.target}</span>}
    </div>
    <TicketRatingBadge rating={rating}/>
    {rating&&rating.hours!==null&&rating.cost!==null&&<span>{summary.resources}</span>}
    {rating&&!disabled&&<button type="button" className="ticket-rating-reset" onClick={()=>onChange(undefined)}>Effacer la cotation</button>}
   </div>
  </fieldset>
 </details>;
}
