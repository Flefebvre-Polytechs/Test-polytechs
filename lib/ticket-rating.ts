import {engagement,priority} from './quality-actions';

export const ratingLevels=[1,2,3,4,5] as const;
export const ticketImpactScales={
 people:{label:'Personnes',levels:[
  'Gêne, aucun soin',
  'Soin sur place, sans arrêt de travail',
  'Accident du travail avec arrêt',
  'Arrêt long, séquelles ou maladie professionnelle',
  'Décès ou invalidité permanente',
 ]},
 machine:{label:'Machines',levels:[
  'Arrêt de moins de 1 h',
  'Arrêt de 1 à 8 h ou pièce d’usure',
  'Arrêt de 8 h à 3 jours',
  'Arrêt de plus de 3 jours ou organe majeur',
  'Perte d’un moyen critique, ligne arrêtée plus de 2 semaines',
 ]},
 environment:{label:'Environnement',levels:[
  'Écart interne, sans suite',
  'Dépassement d’un seuil interne',
  'Dépassement d’un seuil réglementaire à déclarer',
  'Pollution vers l’extérieur ou écart ICPE',
  'Atteinte durable ou suites pénales',
 ]},
 product:{label:'Produit / client',levels:[
  'Dérive rattrapée en interne',
  'Non-conformité bloquée avant expédition',
  'Non-conformité livrée ou réclamation client',
  'Rappel produit ou arrêt de la ligne du client',
  'Risque pour l’utilisateur final ou perte d’homologation',
 ]},
} as const;
export const ticketExposureScale=[
 {label:'Très rare et très bref',hint:'Moins d’une fois par an, quelques minutes, une personne.'},
 {label:'Occasionnel',hint:'Une fois par mois ou par trimestre, moins de 30 min, une à deux personnes.'},
 {label:'Régulier',hint:'Une fois par semaine, jusqu’à 2 h, deux à cinq personnes.'},
 {label:'Quotidien',hint:'Tous les jours, plusieurs heures, plusieurs personnes.'},
 {label:'Permanent ou collectif',hint:'À chaque poste en continu ou plus de cinq personnes exposées.'},
] as const;

type Target=keyof typeof ticketImpactScales;
export const ticketImpactTargets=Object.keys(ticketImpactScales) as Target[];
export type TicketRating={
 impacts:Partial<Record<Target,number>>;
 exposure:number|null;
 majorTarget:Target|null;
 hours:number|null;
 cost:number|null;
 note:string;
 score?:number|null;
};

export const blankTicketRating=():TicketRating=>({impacts:{},exposure:null,majorTarget:null,hours:null,cost:null,note:''});

export function ticketRatingSummary(rating?:TicketRating){
 const highest=Math.max(0,...Object.values(rating?.impacts??{}));
 const multiple=Object.values(rating?.impacts??{}).filter(value=>value>=3).length>=2;
 const mainTargets=highest?ticketImpactTargets.filter(key=>rating?.impacts[key]===highest):[];
 const chosen=rating?.majorTarget&&mainTargets.includes(rating.majorTarget)?rating.majorTarget:mainTargets[0];
 const gravity=highest?Math.min(5,highest+Number(multiple)):null;
 const exposure=rating?.exposure??null;
 return {gravity,exposure,multiple,mainTargets,chosen,
  target:multiple?'Plusieurs cibles':chosen?ticketImpactScales[chosen].label:'',
  score:gravity&&exposure?gravity*exposure:null,
  priority:priority(gravity,exposure),resources:rating?engagement(rating):'À chiffrer'};
}

const level=(value:unknown)=>typeof value==='number'&&(ratingLevels as readonly number[]).includes(value);
const resource=(value:unknown)=>value===null||typeof value==='number'&&Number.isFinite(value)&&value>=0;

export function ticketRatingError(rating:TicketRating|undefined){
 if(rating===undefined)return '';
 if(!rating||typeof rating!=='object'||Array.isArray(rating)||!rating.impacts||
  typeof rating.impacts!=='object'||Array.isArray(rating.impacts)||
  Object.entries(rating.impacts).some(([key,value])=>!Object.hasOwn(ticketImpactScales,key)||!level(value))||
  rating.exposure!==null&&!level(rating.exposure))return 'Les notes de gravité et d’exposition doivent être comprises entre 1 et 5.';
 if(rating.majorTarget!==null&&!ticketImpactTargets.includes(rating.majorTarget))return 'La cible majeure de la cotation est invalide.';
 if(!resource(rating.hours)||!resource(rating.cost))return 'Renseignez des estimations de ressources positives ou nulles.';
 if(typeof rating.note!=='string'||rating.note.length>2000)return 'Limitez la justification de la cotation à 2 000 caractères.';
 return '';
}

export function storedTicketRating(rating:TicketRating):TicketRating{
 const {impacts,exposure,hours,cost,note}=rating;
 const summary=ticketRatingSummary(rating);
 return {impacts,exposure,majorTarget:summary.multiple?null:summary.chosen??null,hours,cost,note,score:summary.score};
}
