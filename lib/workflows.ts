import {pdpDeadlineErrors} from './prevention-rules';
import {healthEventsWithoutDeclarationFields,modules,type Field} from './modules';
export type QRecord={id?:string;title:string;kind:string;domain:string;status:string;priority:string;owner:string;due:string;description:string;url:string;details:Record<string,string>;created?:string;updated?:string;revision?:number;sourceId?:string};
type Workflow={noun:string;states:string[];closed:string[];dueLabel:string;columns:string[];required:string[];fields:Field[];tip?:string};
const f=(key:string,label:string,type?:string,options?:string[]):Field=>({key,label,type,options});
const extras:Record<string,Field[]>={
Action:[f('measure','Action à réaliser'),f('result','Résultat / preuve de réalisation'),f('verifiedBy','Vérifié par'),f('verifiedDate','Date de vérification','date'),f('effectiveness','Résultat de la vérification d’efficacité')],
Audit:[f('scope','Périmètre / atelier'),f('reference','Référentiel / critères'),f('date','Date de réalisation','date'),f('auditor','Auditeur'),f('finding','Constats et écarts'),f('conclusion','Conclusion')],
'DUERP':[f('evaluated','Date de l’évaluation','date')],
'Analyse environnementale':[f('situation','Situation de fonctionnement',undefined,['Normale','Dégradée','Urgence']),f('evaluated','Date de l’évaluation','date')],
'Gestion des déchets':[f('destination','Installation de destination')],
'Plans de prévention':[f('planType','Type de PDP',undefined,['Annuel','Ponctuel']),f('recurringScope','Périmètre récurrent du cadre annuel'),f('annualPlanId','Cadre annuel rattaché'),f('annualScopeConfirmed','Vérification du cadre pour l’intervention'),f('urgent','Urgence',undefined,['Oui','Non','À vérifier']),f('urgentReason','Motif de l’urgence'),f('urgentImmediateProof','Information immédiate des CSE'),f('inspectionDone','Inspection réalisée'),f('cseEU','Existence du CSE Polytechs'),f('cseEE','Existence des CSE EE et sous-traitants'),f('cseEUDate','Information du CSE Polytechs','date'),f('cseEEDate','Information des CSE EE et sous-traitants','date'),f('cseEUProof','Preuve d’information CSE Polytechs'),f('cseEEProof','Preuve d’information CSE EE et sous-traitants'),f('cseEUAbsence','Absence de CSE Polytechs'),f('cseEEAbsence','Absence de CSE EE et sous-traitants'),f('notifyUserIds','Destinataires internes'),f('contact','Contact de l’entreprise extérieure'),f('validator','Validation interne par'),f('regime','Cadre de l’opération',undefined,['Intervention entreprise extérieure','Chargement / déchargement','Chantier soumis à coordination SPS / clos indépendant']),f('hours','Heures prévisibles de l’opération, sous-traitants inclus','number'),f('dangerous','Travaux relevant de la liste du 19 mars 1993',undefined,['À déterminer','Oui','Non']),f('subcontractors','Entreprises sous-traitantes'),f('euRepresentative','Représentant Polytechs'),f('eeRepresentative','Représentant entreprise extérieure'),f('inspectionAttendees','Participants à l’inspection'),f('sector','Périmètre délimité'),f('dangerZones','Zones dangereuses matérialisées'),f('circulation','Circulation et accès'),f('facilities','Accès aux installations mises à disposition'),f('instructions','Consignes communiquées et briefing'),f('equipment','Matériels, installations et entretien'),f('emergency','Secours et urgence'),f('coordination','Coordination et commandement'),f('maintenance','Répartition des charges d’entretien des locaux'),f('medical','Postes relevant d’un suivi individuel renforcé, ou aucun'),f('asbestos','Documents amiante à joindre le cas échéant'),f('riskRowsJson','Phases, risques d’interférence et mesures'),f('drivingNeeded','Conduite d’engins',undefined,['Oui','Non','À vérifier']),f('habilitationNeeded','Habilitations particulières',undefined,['Oui','Non','À vérifier']),f('loanNeeded','Prêt de matériel',undefined,['Oui','Non','À vérifier']),f('chemicalsNeeded','Produits chimiques / FDS',undefined,['Oui','Non','À vérifier']),f('externalRiskNeeded','Analyse de risques EE à recevoir',undefined,['Oui','Non','À vérifier']),f('methodNeeded','Mode opératoire EE à recevoir',undefined,['Oui','Non','À vérifier']),f('credentialsJson','Autorisations et habilitations'),f('loansJson','Matériels prêtés'),f('agreementEU','Accord du représentant Polytechs'),f('agreementEE','Accord du représentant extérieur'),f('inspectionNotice','Information écrite de l’inspection du travail'),f('briefing','Information des intervenants avant démarrage'),f('changes','Évolutions et réévaluation'),f('completedAt','Clôture de l’opération','date')],
'Gestion documentaire':[f('approver','Approbateur'),f('approved','Date d’approbation','date')],
'RSE':[f('period','Période de suivi'),f('measured','Date de mesure','date')],
'Accidents du travail':[f('analysis','Analyse des causes'),f('employeeNoticeAt','Date de signalement à l’employeur','date'),f('declarant','Responsable de la démarche externe'),f('externalDeclaredAt','Date de déclaration à l’Assurance Maladie','date'),f('externalReference','Référence de la déclaration externe')]
};
function fields(kind:string){const base=modules[kind]?.fields||[];const removed=kind==='Gestion documentaire'?['validation','review']:kind==='Plans de prévention'?['validation']:kind==='Réglementation'?['compliance']:kind==='EPI'?['check']:[];return [...base.filter(f=>!removed.includes(f.key)),...(extras[kind]||[]).filter(f=>!base.some(b=>b.key===f.key))];}
function w(kind:string,noun:string,states:string[],closed:string[],dueLabel:string,columns:string[],required:string[],tip?:string):Workflow{return {noun,states,closed,dueLabel,columns,required,fields:fields(kind),tip};}
export const flows:Record<string,Workflow>={
Action:w('Action','action',['À faire','En cours','À vérifier','Clôturée'],['Clôturée'],'Échéance de réalisation',['measure','result'],['measure']),
Audit:w('Audit','audit',['À planifier','Planifié','Réalisé','Clôturé'],['Clôturé'],'Date prévue de l’audit',['scope','auditor'],['scope','reference']),
'Gestion des déchets':w('Gestion des déchets','mouvement de déchets',['Prévu','Enlevé','Traçabilité à compléter','Dossier complet'],['Dossier complet'],'Prochain suivi',['quantity','code','collector'],['code','collector'],'Un mouvement correspond à un enlèvement. Les quantités sont enregistrées en kilogrammes.'),
'Analyse environnementale':w('Analyse environnementale','aspect environnemental',['À évaluer','Évalué','À réviser'],[],'Prochaine révision',['activity','aspect','impact'],['activity','aspect','impact']),
RSE:w('RSE','objectif RSE',['À définir','En cours','Atteint','Non atteint'],['Atteint','Non atteint'],'Date cible',['indicator','target','actual'],['goal','indicator','period']),
'Accidents du travail':w('Accidents du travail','accident du travail',['Signalé','En analyse','Actions en cours','Clôturé'],['Clôturé'],'Prochain suivi interne',['date','eventType','place','person'],['date','place','circumstances'],'Ce registre assure le suivi interne. Il ne transmet aucune déclaration officielle.'),
'Situations dangereuses':w('Situations dangereuses','situation dangereuse',['Signalée','Mise en sécurité','Actions en cours','Clôturée'],['Clôturée'],'Échéance de traitement',['date','place','danger'],['date','place','danger']),
DUERP:w('DUERP','risque professionnel',['À évaluer','Évalué','À réviser'],[],'Prochaine révision',['unit','danger','score'],['unit','activity','danger'],'Chaque fiche correspond à un risque d’une unité de travail. La cotation indicative doit être adaptée à la méthode validée par Polytechs.'),
EPI:w('EPI','dotation EPI',['À remettre','En service','À remplacer','Retiré'],['Retiré'],'Prochain contrôle / renouvellement',['equipment','assignee','quantity'],['equipment','assignee','quantity'],'Le passage à « En service » débite le stock inventorié de la référence choisie. Une fiche « À remettre » ne modifie pas le solde.'),
'Plans de prévention':w('Plans de prévention','plan de prévention',['À préparer','À valider','Validé','Clôturé'],['Clôturé'],'Prochaine revue du plan',['contractor','start','end'],['contractor'],'La validation ici est un suivi interne, sans signature électronique. Joignez le lien du plan validé.'),
'Gestion documentaire':w('Gestion documentaire','document',['Brouillon','À valider','Approuvé','Obsolète'],['Obsolète'],'Prochaine révision',['reference','version','category'],['reference','version','category'],'Une fiche suit un document et sa version courante. Le fichier est accessible par un lien interne ; les anciennes fiches restent consultables dans l’historique.'),
Réglementation:w('Réglementation','exigence',['À évaluer','Conforme','Non conforme','Non applicable'],['Non applicable'],'Prochaine vérification',['reference','requirement','checked'],['reference','scope','requirement'],'Registre manuel : renseignez une source officielle, votre évaluation et les preuves associées.'),
'Amélioration continue':w('Amélioration continue','constat d’amélioration',['À analyser','En traitement','À vérifier','Clôturé'],['Clôturé'],'Prochain suivi',['origin','finding','cause'],['origin','finding'],'Le constat est enregistré ici ; ses actions sont créées et suivies dans le plan d’actions commun.')
};
export const blank:QRecord={title:'',kind:'Action',domain:'Sécurité',status:'À faire',priority:'Normale',owner:'',due:'',description:'',url:'',details:{},sourceId:''};
export function normalize(raw:any):QRecord{const details=typeof raw.details==='string'?JSON.parse(raw.details||'{}'):{...(raw.details||{})};for(const key of Object.keys(details))if(details[key]==='Non renseigné')details[key]='';let kind=raw.kind;if(kind==='Incident')kind='Situations dangereuses';if(kind==='Document')kind='Gestion documentaire';const flow=flows[kind];let status=raw.status;if(flow&&!flow.states.includes(status)){const old=status==='Terminé'?2:status==='En cours'?1:0;const maps:Record<string,string[]>={'Gestion documentaire':['Brouillon','À valider','Approuvé'],'Plans de prévention':['À préparer','À valider','Validé'],Réglementation:['À évaluer','À évaluer','Conforme'],EPI:['À remettre','En service','Retiré'],DUERP:['À évaluer','À réviser','Évalué'],'Analyse environnementale':['À évaluer','À réviser','Évalué'],Action:['À faire','En cours','Clôturée']};status=(maps[kind]||[flow.states[0],flow.states[1],flow.states.at(-1)!])[old];if(kind==='Gestion documentaire'&&flow.states.includes(details.validation))status=details.validation;if(kind==='Réglementation'&&flow.states.includes(details.compliance))status=details.compliance;}
return {...blank,...raw,kind,status,details,sourceId:raw.sourceId||raw.source_id||'',due:raw.due||details.review||details.check||'',revision:raw.revision||1};}
export function closed(r:QRecord){return flows[r.kind]?.closed.includes(r.status)||false;}
export function score(r:QRecord){const g=Number(r.details.severity),f=Number(r.details.frequency);return g>=1&&g<=5&&f>=1&&f<=5?g*f:null;}
export function dateToday(){const p=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris'}).format(new Date());return p;}
export function dateValid(s:string){return /^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;}
export function fieldLabel(kind:string,key:string){return key==='score'?'Cotation indicative':flows[kind]?.fields.find(f=>f.key===key)?.label||key;}
export function dueEvents(r:QRecord){if(closed(r))return [];const events:{record:QRecord;date:string;label:string}[]=[];if(r.due&&!(r.kind==='Audit'&&r.status==='Réalisé'))events.push({record:r,date:r.due,label:flows[r.kind]?.dueLabel||'Échéance'});if(r.kind==='Plans de prévention'&&r.details.end&&r.details.end!==r.due)events.push({record:r,date:r.details.end,label:'Fin d’intervention'});return events;}
export function validate(r:QRecord,all:QRecord[]=[],hasLinkedHealthAnalysis=false):string[]{const errors:string[]=[];const flow=flows[r.kind];if(!flow)return ['Module inconnu.'];if(!r.title.trim())errors.push('Renseignez un intitulé.');if(!flow.states.includes(r.status))errors.push('Le statut est incompatible avec ce module.');if(modules[r.kind]&&r.domain!==modules[r.kind].domain&& !['Réglementation','Gestion documentaire','Amélioration continue'].includes(r.kind))errors.push('Le domaine est incompatible avec ce module.');
if(r.due&&!dateValid(r.due))errors.push('Échéance invalide.');if(r.url){try{if(!['http:','https:'].includes(new URL(r.url).protocol))errors.push('Le lien doit utiliser HTTPS ou HTTP.');}catch{errors.push('Le lien du document est invalide.');}}
for(const f of flow.fields){const v=r.details[f.key]||'';if(v&&f.type==='date'&&!dateValid(v))errors.push(`${f.label} : date invalide.`);if(v&&f.type==='number'&&(!Number.isFinite(Number(v))||Number(v)<0))errors.push(`${f.label} : indiquez un nombre positif ou nul.`);if(v&&f.options&&!f.options.includes(v))errors.push(`${f.label} : valeur invalide.`);}
const required=[...flow.required];const need=(key:string,label?:string)=>{if(!r.details[key]?.trim())errors.push(`Renseignez ${label||fieldLabel(r.kind,key)}.`);};required.forEach(k=>need(k));
if(r.status!==flow.states[0]&&!r.owner.trim())errors.push('Attribuez un responsable avant de faire avancer la fiche.');
if(r.kind==='Action'){if(['En cours','À vérifier','Clôturée'].includes(r.status)&&!r.due)errors.push('Une action engagée doit avoir une échéance.');if(['À vérifier','Clôturée'].includes(r.status))need('result');if(r.status==='Clôturée'){['verifiedBy','verifiedDate','effectiveness'].forEach(k=>need(k));}}
if(['DUERP','Analyse environnementale'].includes(r.kind)&&r.status==='Évalué'){['severity','frequency','controls','evaluated'].forEach(k=>need(k));if(!r.due)errors.push('Planifiez la prochaine révision.');}
if(r.kind==='Gestion des déchets'&&r.status!=='Prévu'){['quantity','date','treatment','destination'].forEach(k=>need(k));if(r.status==='Dossier complet'&&r.details.dangerous==='Oui')need('bsd');}
if(r.kind==='Accidents du travail'&&!r.id&&!r.details.eventType)errors.push('Choisissez le type d’événement.');
if(['Accidents du travail','Situations dangereuses'].includes(r.kind)&&closed(r)){
 need('immediate');
 if(r.kind==='Accidents du travail'){
  if(!hasLinkedHealthAnalysis&&!r.details.analysis?.trim())errors.push('Renseignez les causes dans le ticket lié ou dans l’analyse du registre.');
  if(!healthEventsWithoutDeclarationFields.includes(r.details.eventType)){need('externalDeclaredAt');need('externalReference');}
 }
}
if(r.kind==='Plans de prévention'){
 if(['À valider','Validé','Clôturé'].includes(r.status))errors.push(...pdpDeadlineErrors(r,dateToday()));
 const d=r.details,active=['À valider','Validé','Clôturé'].includes(r.status);
 if(d.start&&d.end&&d.end<d.start)errors.push('La fin d’intervention précède le début.');
 if(d.inspection&&d.start&&d.inspection>d.start)errors.push('L’inspection commune doit précéder ou coïncider avec le début.');
 if(active){
  if(d.regime&&d.regime!=='Intervention entreprise extérieure')errors.push('Cette opération relève d’un autre dispositif : protocole de sécurité ou coordination SPS.');
  for(const key of ['operation','place','start','end','inspection','euRepresentative','eeRepresentative','inspectionAttendees','sector','dangerZones','circulation','facilities','instructions','equipment','emergency','coordination','maintenance','medical','validator'])need(key);
  if(d.dangerous!=='Oui'&&d.dangerous!=='Non')errors.push('Vérifiez l’appartenance à la liste des travaux dangereux du 19 mars 1993.');
  if(!d.hours||!Number.isFinite(Number(d.hours)))errors.push('Renseignez le total des heures prévisibles, sous-traitants inclus.');
  let rows:unknown;try{rows=JSON.parse(d.riskRowsJson||'[]')}catch{rows=null}
  if(!Array.isArray(rows)||!rows.length||rows.length>30||rows.some(x=>!x||typeof x!=='object'||['phase','hazard','measure','responsible'].some(k=>typeof (x as Record<string,unknown>)[k]!=='string'||!(x as Record<string,string>)[k].trim())))errors.push('Analysez chaque phase : risque d’interférence, mesure et entreprise responsable.');
  for(const key of ['drivingNeeded','habilitationNeeded','loanNeeded','chemicalsNeeded','externalRiskNeeded','methodNeeded'])if(!['Oui','Non'].includes(d[key]))errors.push(`Déterminez : ${fieldLabel(r.kind,key)}.`);
  const parsed=(key:string)=>{try{return JSON.parse(d[key]||'[]')}catch{return null}};
  const credentials=parsed('credentialsJson');
  if(!Array.isArray(credentials)||credentials.length>30||credentials.some(x=>!x||!['Conduite','Habilitation','Formation'].includes(x.type)||['person','equipment','issuer','reference','expiry'].some(k=>typeof x[k]!=='string'||!x[k].trim())||!dateValid(x.expiry)))errors.push('Complétez les autorisations : intervenant, matériel ou travaux, émetteur, référence et échéance.');
  else{
   if(d.drivingNeeded==='Oui'&&(!credentials.some(x=>x.type==='Conduite')||credentials.some(x=>x.type==='Conduite'&&(x.medicalChecked!=='Oui'||x.siteBriefing!=='Oui'))))errors.push('Conduite : pour chaque intervenant, vérifiez l’autorisation de l’employeur, l’attestation médicale auprès de celui-ci et les consignes du site.');
   if(d.habilitationNeeded==='Oui'&&!credentials.some(x=>x.type==='Habilitation'))errors.push('Renseignez les habilitations applicables aux travaux.');
   if(credentials.some(x=>x.expiry<d.end))errors.push('Une autorisation ou habilitation expire avant la fin prévisionnelle de l’intervention.');
  }
  const loans=parsed('loansJson');
  if(!Array.isArray(loans)||loans.length>20||loans.some(x=>!x||['equipment','condition','controls','responsible'].some(k=>typeof x[k]!=='string'||!x[k].trim())))errors.push('Complétez chaque prêt : matériel, état, contrôles et responsable.');
  else{
   if(d.loanNeeded==='Oui'&&!loans.length)errors.push('Décrivez le matériel prêté, son état et ses contrôles.');
   if(r.status==='Clôturé'&&loans.some(x=>!dateValid(x.returnedAt)||x.returnedAt>dateToday()))errors.push('Consignez la date du retour effectif de chaque matériel prêté avant clôture.');
  }
 }
 if(['Validé','Clôturé'].includes(r.status)){
  need('agreementEU');need('agreementEE');if(!r.url)errors.push('Ajoutez le lien vers le plan arrêté et conservé dans la GED.');
  if((Number(d.hours)>=400||d.dangerous==='Oui')&&!d.inspectionNotice?.trim())errors.push('Consignez l’information écrite de l’inspection du travail sur l’ouverture des travaux.');
 }
 if(r.status==='Clôturé'){need('briefing');need('completedAt');if(d.completedAt>dateToday())errors.push('La clôture ne peut pas être datée dans le futur.');}
}
if(r.kind==='Gestion documentaire'&&r.status==='Approuvé'){need('approver');need('approved');if(!r.url)errors.push('Ajoutez le lien du document approuvé.');if(!r.due)errors.push('Planifiez la prochaine révision du document.');}
if(r.kind==='Réglementation'&&r.status!=='À évaluer'){need('checked');need('proof');if(!r.url)errors.push('Ajoutez le lien vers la source réglementaire.');}
if(r.kind==='EPI'){const quantity=Number(r.details.quantity);if(r.details.quantity&&(!Number.isSafeInteger(quantity)||quantity<1||quantity>1000000))errors.push('La quantité remise doit être un nombre entier positif.');if(r.status==='En service'){need('date');if(quantity<=0)errors.push('Une dotation en service doit avoir une quantité supérieure à zéro.');}}
if(r.kind==='Audit'&&['Réalisé','Clôturé'].includes(r.status)){need('date');need('auditor');need('finding');if(closed(r))need('conclusion');}
if(r.kind==='RSE'&&closed(r)){need('target');need('actual');need('measured');}
if(r.kind==='Amélioration continue'&&closed(r)){need('cause');need('effectiveness');}
const factualDates=['verifiedDate','evaluated','approved','checked','measured','externalDeclaredAt','employeeNoticeAt'];if(['Accidents du travail','Situations dangereuses'].includes(r.kind))factualDates.push('date');for(const k of factualDates)if(r.details[k]&&r.details[k]>dateToday())errors.push(`${fieldLabel(r.kind,k)} ne peut pas être dans le futur.`);
if(r.kind==='Audit'&&r.status==='Planifié'&&!r.due)errors.push('Un audit planifié doit avoir une date prévue.');
if(r.sourceId){const source=all.find(x=>x.id===r.sourceId);if(source&&closed(source)&&!r.id)errors.push('Rouvrez la fiche d’origine avant de créer une action.');if(r.kind!=='Action'||!source||source.kind==='Action')errors.push('L’origine doit être une fiche existante autre qu’une action.');}
if(closed(r)&&r.kind!=='Action'&&all.some(x=>x.kind==='Action'&&x.sourceId===r.id&&!closed(x)))errors.push('Clôturez les actions liées avant de clôturer cette fiche.');
return [...new Set(errors)];}
