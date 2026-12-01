import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import ts from 'typescript';
import {DatabaseSync} from 'node:sqlite';
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'polytechs-quality-')),db=new DatabaseSync(':memory:');
fs.writeFileSync(path.join(dir,'prevention-documents.mjs'),'export const planAccess=async()=>null;');
function statement(sql,args=[]){return {bind(...values){return statement(sql,values)},async first(){return db.prepare(sql).get(...args)||null},async all(){return {results:db.prepare(sql).all(...args)}},async run(){return {meta:{changes:Number(db.prepare(sql).run(...args).changes)}}}}}
globalThis.qaDb={prepare:statement,async batch(ss){db.exec('BEGIN');try{const r=[];for(const s of ss)r.push(await s.run());db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}}};
globalThis.qaUser={id:'admin',displayName:'QSSE',role:'admin'};globalThis.qaAllowed=true;
const files=new Map();globalThis.qaBucket={async put(k,v){files.set(k,v)},async delete(k){files.delete(k)},async get(k){return files.has(k)?{body:files.get(k)}:null}};
function compile(name,s){for(const [from,to] of [['./team-access','./teams.mjs'],['./prevention-documents','./prevention-documents.mjs'],['@/lib/notification-access','./notification-access.mjs'],['@/lib/ticket-labels','./ticket-labels.mjs'],['@/lib/ticket-rating','./ticket-rating.mjs'],['./quality-actions','./quality-actions.mjs'],['./hub','./hub.mjs'],['@/lib/document-file','./document-file.mjs'],['@/lib/gmao-server','./gmao-server.mjs'],['@/db/raw','./raw.mjs'],['@/lib/access','./access.mjs'],['@/lib/team-access','./teams.mjs'],['@/lib/hub','./hub.mjs'],['@/lib/quality-server','./quality-server.mjs'],['@/lib/quality-private-source','./source.mjs'],['@/lib/quality-actions','./quality-actions.mjs'],['@/lib/ged-server','./ged-server.mjs'],['./quality-private-source','./source.mjs'],['./hub','./hub.mjs']])s=s.replaceAll("'"+from+"'","'"+to+"'");fs.writeFileSync(path.join(dir,name+'.mjs'),ts.transpileModule(s,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText)}
try{
fs.writeFileSync(path.join(dir,'raw.mjs'),'export const database=()=>globalThis.qaDb;export const bucket=()=>globalThis.qaBucket;');
fs.writeFileSync(path.join(dir,'access.mjs'),`export const checkOrigin=()=>true;export const requireRole=async(req,role)=>role==='editor'&&globalThis.qaUser.role==='reader'?{error:Response.json({error:'reader'},{status:403})}:{user:globalThis.qaUser};`);
fs.writeFileSync(path.join(dir,'teams.mjs'),`export const teamsAllowed=async()=>globalThis.qaAllowed;export const someTeamAllowed=teamsAllowed;export const teamContentVisible=(allowed,ids)=>(!ids.includes('rh')||allowed.has('rh'))&&(!ids.length||ids.some(id=>allowed.has(id)));export const accessibleTeams=async()=>new Set(globalThis.qaAllowed?['qsse']:[]);`);
fs.writeFileSync(path.join(dir,'ged-server.mjs'),`export const gedUsers=async()=>[{id:'admin',qsse:true},{id:'editor',qsse:false}];export const gedDocuments=async()=>new Map();`);
fs.writeFileSync(path.join(dir,'gmao-server.mjs'),'export const gmaoTicketContributor=async()=>false;export const gmaoTicketReader=async()=>false;');
compile('notification-access',fs.readFileSync('lib/notification-access.ts','utf8'));compile('ticket-labels',fs.readFileSync('lib/ticket-labels.ts','utf8'));compile('document-file',fs.readFileSync('lib/document-file.ts','utf8'));compile('hub',fs.readFileSync('lib/hub.ts','utf8'));compile('quality-actions',fs.readFileSync('lib/quality-actions.ts','utf8'));compile('ticket-rating',fs.readFileSync('lib/ticket-rating.ts','utf8'));
const lib=await import(path.join(dir,'quality-actions.mjs'));
const base={...lib.blankQualityAction('2026-10-01'),id:'source-1',reference:'AC-1',action:'Vérifier la protection',gravity:4,exposure:4,target:'Humaine'};
fs.writeFileSync(path.join(dir,'source.mjs'),'export const qualitySource='+JSON.stringify({source:'test.xlsx',records:[base],owners:{'M2 - QSSE':'Responsable'},guide:[],trace:[],methods:[],origins:[]})+';');
compile('quality-server',fs.readFileSync('lib/quality-server.ts','utf8'));compile('quality-route',fs.readFileSync('app/api/quality-actions/route.ts','utf8'));compile('hub-route',fs.readFileSync('app/api/hub/route.ts','utf8'));compile('ticket-files',fs.readFileSync('app/api/ticket-files/route.ts','utf8'));
db.exec(fs.readFileSync('drizzle/0015_long_swordsman.sql','utf8').replaceAll('--> statement-breakpoint',''));
db.exec(`CREATE TABLE hub_tickets(id TEXT PRIMARY KEY,data TEXT,revision INTEGER,created_at TEXT,updated_at TEXT,author TEXT);CREATE TABLE hub_comments(id TEXT PRIMARY KEY,ticket_id TEXT,body TEXT,author_id TEXT,author TEXT,created_at TEXT);CREATE TABLE hub_files(id TEXT PRIMARY KEY,ticket_id TEXT,name TEXT,mime TEXT,size INTEGER,author TEXT,created_at TEXT);CREATE TABLE hub_notifications(id TEXT,user_id TEXT,title TEXT,href TEXT,seen INTEGER,created_at TEXT);CREATE TABLE users(id TEXT PRIMARY KEY,display_name TEXT,role TEXT NOT NULL DEFAULT 'admin');CREATE TABLE teams(id TEXT PRIMARY KEY);INSERT INTO teams VALUES('qsse');INSERT INTO users(id,display_name) VALUES('admin','QSSE');`);
const quality=await import(path.join(dir,'quality-route.mjs')),hub=await import(path.join(dir,'hub-route.mjs')),fileRoute=await import(path.join(dir,'ticket-files.mjs'));
const post=(handler,body)=>handler.POST(new Request('https://example.test/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}));
const action=()=>{const row=db.prepare('SELECT data FROM quality_actions WHERE id=?').get('source-1');return row?JSON.parse(row.data):base};
assert.equal(lib.effectiveness({...base,status:'ANNULEE'}),'Annulée');assert.equal(lib.verificationIssues(base).length,4);assert.ok(lib.actionOrder({...base,due:'2020-01-01'},{...base,due:'2030-01-01'},'2026-10-01')<0);assert.equal(lib.priority(4,4),'P1');assert.equal(lib.priority(4,2),'P2');assert.equal(lib.priority(2,2),'P3');assert.equal(lib.priority(1,1),'P4');assert.equal(lib.priority(null,2),'A COTER');assert.equal(lib.proposedDue(base),'2026-10-31');assert.equal(lib.engagement({...base,hours:8,cost:501}),'Action courante');assert.equal(lib.engagement({...base,hours:201,cost:0}),'Investissement CAPEX');
globalThis.qaUser={id:'reader',displayName:'Lecteur',role:'reader'};assert.equal((await post(quality,{operation:'save',id:base.id,revision:0,data:base})).status,403);
globalThis.qaUser={id:'admin',displayName:'QSSE',role:'admin'};globalThis.qaAllowed=false;assert.equal((await post(quality,{operation:'save',id:base.id,revision:0,data:base})).status,403);globalThis.qaAllowed=true;
assert.equal((await post(quality,{operation:'save',id:base.id,revision:0,data:{...base,gravity:6}})).status,400);
assert.equal((await post(quality,{operation:'save',id:base.id,revision:0,data:{...base,due:'2020-01-01'}})).status,400);
assert.equal((await post(quality,{operation:'save',id:base.id,revision:0,data:base})).status,200);assert.equal((await post(quality,{operation:'save',id:base.id,revision:0,data:base})).status,409);
let a=action();assert.equal((await post(quality,{operation:'ticket',id:a.id,revision:a.revision})).status,200);a=action();assert.ok(a.ticketId);assert.equal((await post(quality,{operation:'ticket',id:a.id,revision:a.revision})).status,200);assert.equal(db.prepare('SELECT count(*) n FROM hub_tickets').get().n,1);
assert.equal((await post(quality,{operation:'verify',id:a.id,revision:a.revision,note:'Contrôle'})).status,400);
assert.equal((await post(quality,{operation:'save',id:a.id,revision:a.revision,data:{...a,status:'SOLDEE',criterion:'Zéro exposition',effectiveEvidence:'Mesure réalisée',afterGravity:2,afterExposure:2}})).status,200);a=action();assert.equal(lib.effectiveness(a),'À vérifier');
globalThis.qaUser={id:'editor',displayName:'Pilote',role:'editor'};assert.equal((await post(quality,{operation:'verify',id:a.id,revision:a.revision,note:'Contrôle'})).status,403);
globalThis.qaUser={id:'admin',displayName:'QSSE',role:'admin'};assert.equal((await post(quality,{operation:'verify',id:a.id,revision:a.revision,note:'Protection efficace, mesure vérifiée'})).status,200);a=action();assert.equal(lib.effectiveness(a),'Efficace');
assert.equal((await post(quality,{operation:'save',id:a.id,revision:a.revision,data:{...a,afterGravity:4,afterExposure:4}})).status,200);a=action();assert.equal(lib.effectiveness(a),'À vérifier');assert.equal((await post(quality,{operation:'verify',id:a.id,revision:a.revision,note:'Risque inchangé'})).status,200);a=action();assert.equal(lib.effectiveness(a),'Non efficace');
const follow={...lib.blankQualityAction('2026-10-01'),action:'Revoir la protection',reference:'AC-2'};assert.equal((await post(quality,{operation:'save',id:'',revision:0,parentId:a.id,data:follow})).status,200);assert.equal(db.prepare('SELECT count(*) n FROM quality_actions').get().n,2);
let t=db.prepare('SELECT * FROM hub_tickets WHERE id=?').get(a.ticketId);assert.equal((await post(hub,{action:'archive-ticket',id:t.id,revision:t.revision,archive:true})).status,400);const td={...JSON.parse(t.data),status:'Clôturé',pilot:'admin'};db.prepare('UPDATE hub_tickets SET data=? WHERE id=?').run(JSON.stringify(td),t.id);
assert.equal((await post(hub,{action:'archive-ticket',id:t.id,revision:t.revision-1,archive:true})).status,409);assert.equal((await post(hub,{action:'archive-ticket',id:t.id,revision:t.revision,archive:true})).status,200);t=db.prepare('SELECT * FROM hub_tickets WHERE id=?').get(t.id);assert.ok(JSON.parse(t.data).archivedAt);
assert.equal((await (await hub.GET(new Request('https://example.test/api?scope=tickets'))).json()).rows.length,0);assert.equal((await (await hub.GET(new Request('https://example.test/api?scope=tickets&archive=1'))).json()).rows.length,1);
assert.equal((await post(hub,{action:'comment',ticketId:t.id,body:'Commentaire',recipients:[]})).status,403);assert.equal((await post(hub,{action:'ticket',id:t.id,revision:t.revision,data:td})).status,403);
const form=new FormData();form.set('ticketId',t.id);form.set('file',new File(['%PDF-test'],'test.pdf'));assert.equal((await fileRoute.POST(new Request('https://example.test/api',{method:'POST',body:form}))).status,403);assert.equal(files.size,0);
assert.equal((await post(hub,{action:'archive-ticket',id:t.id,revision:t.revision,archive:false})).status,200);assert.equal((await (await hub.GET(new Request('https://example.test/api?scope=tickets'))).json()).rows.length,1);assert.equal(db.prepare('SELECT count(*) n FROM hub_comments WHERE ticket_id=?').get(t.id).n,2);
// Optional integrity check for the private import; all API tests above use synthetic fixtures.
if(fs.existsSync('private/quality-actions-source.json')){
const src=JSON.parse(fs.readFileSync('private/quality-actions-source.json','utf8'));assert.equal(src.records.length,628);assert.equal(new Set(src.records.map(a=>a.id)).size,628);assert.equal(src.records.filter(a=>lib.priority(a.gravity,a.exposure)==='A COTER').length,443);assert.equal(src.records.filter(a=>a.status==='ANNULEE').length,99);
console.log('Import privé : 628 actions, identifiants et répartitions vérifiés.');
}else console.log('Import privé absent : contrôle du catalogue réservé à son environnement propriétaire.');

// Ticket tags must survive the real ticket save path and reject cross-theme IDs.
db.exec(fs.readFileSync('drizzle/0029_ticket_labels.sql','utf8'));
db.exec(fs.readFileSync('drizzle/0050_ticket_label_removal.sql','utf8'));
globalThis.qaUser={id:'admin',displayName:'QSSE',role:'admin'};globalThis.qaAllowed=true;
const {newTicket,eightDProgress}=await import(path.join(dir,'hub.mjs'));
const tagged={...newTicket(),title:'Fuite atelier',category:'Environnement',teams:['qsse'],topicTags:['env-water','env-spill'],locationTags:['place-maris-51']};
let labelSave=await post(hub,{action:'ticket',data:tagged});assert.equal(labelSave.status,200);
const taggedId=(await labelSave.json()).id;let stored=JSON.parse(db.prepare('SELECT data FROM hub_tickets WHERE id=?').get(taggedId).data);assert.deepEqual(stored.topicTags,tagged.topicTags);assert.deepEqual(stored.locationTags,tagged.locationTags);
assert.equal((await post(hub,{action:'ticket',id:taggedId,revision:1,data:{...stored,category:'Sécurité'}})).status,400);
db.prepare('UPDATE ticket_labels SET deleted_at=? WHERE id=?').run('2026-11-25T10:00:00Z','env-water');
assert.equal((await post(hub,{action:'ticket',data:tagged})).status,400);
assert.equal((await post(hub,{action:'ticket',id:taggedId,revision:1,data:{...stored,description:'Constat complété'}})).status,200);
assert.deepEqual(JSON.parse(db.prepare('SELECT data FROM hub_tickets WHERE id=?').get(taggedId).data).topicTags,tagged.topicTags);
assert.equal((await post(hub,{action:'ticket',id:taggedId,revision:2,data:{...stored,topicTags:[],locationTags:[]}})).status,200);
stored=JSON.parse(db.prepare('SELECT data FROM hub_tickets WHERE id=?').get(taggedId).data);assert.deepEqual(stored.topicTags,[]);assert.deepEqual(stored.locationTags,[]);
// The ticket endpoint must preserve both report layouts and reject invalid controls.
const report={...newTicket(),title:'Réclamation client',category:'Qualité',teams:['qsse'],
 actions:[{id:'correct',title:'Contrôler le dosage',pilot:'',due:'2026-12-01',done:false}],
 analysis:{method:'8d',values:{d4:'Réponse de la trame précédente',customer:'Client test',batchNumber:'LOT-21',
  'completed-d1':'Oui',sampleRequest:'Oui',sampleQuantity:'12.5',samplesResult:'Non conforme',productionResult:'Conforme',
  'root-dosing':'Oui',effectivenessDue2:'2026-12-15','validated-report':'2026-11-21','validator-report':'Nom · Qualité'},
  causes:[{id:'root',parentId:null,answer:'Dosage irrégulier',actionId:'correct'}]}};
const reportSave=await post(hub,{action:'ticket',data:report});assert.equal(reportSave.status,200);
const reportId=(await reportSave.json()).id;
const storedReport=JSON.parse(db.prepare('SELECT data FROM hub_tickets WHERE id=?').get(reportId).data);
assert.deepEqual(storedReport.analysis,report.analysis);
const statuses=(analysis,actions)=>eightDProgress(analysis,actions).map(step=>step.status);
assert.deepEqual(statuses(storedReport.analysis,storedReport.actions),['complete','todo','active','active','active','active','active','active']);
const reopened={...report.analysis,values:{...report.analysis.values,'completed-d1':''}};
assert.equal(statuses(reopened,report.actions)[0],'active');
assert.equal(statuses(reopened,report.actions)[5],'active');
assert.equal(statuses(reopened,report.actions.map(action=>({...action,done:true})))[5],'complete');
assert.deepEqual(statuses({method:'8d',values:{d8:'Ancienne fiche'}},[]),Array(8).fill('todo'));
for(const values of [{samplesResult:'Inconnu'},{sampleQuantity:'-1'},{effectivenessDue2:'2026-02-30'},{'root-unknown':'Oui'},{'completed-d1':'Non'},{'completed-d6':'Oui'}]){
 const invalid={...report,analysis:{...report.analysis,values:{...report.analysis.values,...values}}};
 assert.equal((await post(hub,{action:'ticket',id:reportId,revision:1,data:invalid})).status,400);
}
const invalidLink={...report,analysis:{...report.analysis,causes:[{...report.analysis.causes[0],actionId:'ailleurs'}]}};
assert.equal((await post(hub,{action:'ticket',id:reportId,revision:1,data:invalidLink})).status,400);
const legacy={...report,analysis:{method:'8d',values:{d1:'Équipe précédente',d8:'Clôture précédente'}}};
assert.equal((await post(hub,{action:'ticket',id:reportId,revision:1,data:legacy})).status,200);
assert.deepEqual(JSON.parse(db.prepare('SELECT data FROM hub_tickets WHERE id=?').get(reportId).data).analysis,legacy.analysis);
console.log('Rapport 8D : enregistrement, ancien format, contrôles, suivi des étapes et rattachement des actions vérifiés.');

db.exec(fs.readFileSync('drizzle/0053_ticket_rank_two.sql','utf8'));
db.exec("INSERT INTO teams VALUES('maintenance'),('rh');");
const {blankTicketRating,ticketRatingSummary}=await import(path.join(dir,'ticket-rating.mjs'));
const rating={...blankTicketRating(),impacts:{people:3,machine:3},exposure:4,hours:8,cost:500,note:'Deux conséquences retenues.',score:999};
assert.deepEqual(ticketRatingSummary(rating),{gravity:4,exposure:4,multiple:true,mainTargets:['people','machine'],chosen:'people',target:'Plusieurs cibles',score:16,priority:'P1',resources:'Quick-win'});
assert.equal(ticketRatingSummary({...rating,impacts:{people:5,machine:4},exposure:5}).score,25);
assert.equal(ticketRatingSummary({...rating,impacts:{people:2,environment:2},majorTarget:'environment'}).target,'Environnement');
const rootDraft={...newTicket(),title:'Écart à traiter en atelier',category:'Environnement',teams:['qsse'],pilot:'admin',
 topicTags:['env-water','env-spill'],locationTags:['place-maris-51'],rating,
 actions:[{id:'develop',title:'Vérifier le captage',pilot:'admin',due:'2026-12-18',done:false},
  {id:'done',title:'Prévenir l’équipe',pilot:'',due:'',done:true}]};
const create=(data)=>post(hub,{action:'ticket',data});
const findTicket=(id)=>{
 const row=db.prepare('SELECT * FROM hub_tickets WHERE id=?').get(id);
 return {...row,data:JSON.parse(row.data)};
};
const modify=(ticket,data)=>post(hub,{action:'ticket',id:ticket.id,revision:ticket.revision,data});
const getHub=async(query)=>(await hub.GET(new Request('https://example.test/api?'+query))).json();
for(const badRating of [{...rating,impacts:{people:6}},{...rating,impacts:{unknown:4}},{...rating,exposure:'4'},{...rating,hours:-2}]){
 assert.equal((await create({...rootDraft,topicTags:[],rating:badRating})).status,400);
}
assert.equal((await create({...rootDraft,topicTags:[],parentAction:{ticketId:'elsewhere',actionId:'fake'}})).status,400);
assert.equal((await create({...rootDraft,topicTags:[],actions:[{...rootDraft.actions[0],childTicketId:'forged'}]})).status,400);
db.prepare('UPDATE ticket_labels SET deleted_at=NULL WHERE id=?').run('env-water');
const parentSaved=await create(rootDraft);assert.equal(parentSaved.status,200,await parentSaved.clone().text());
const parentId=(await parentSaved.json()).id;
let parent=findTicket(parentId);
assert.equal(parent.data.rating.score,16);
assert.equal((await getHub('scope=tickets&sort=priority')).rows[0].id,parentId);
db.prepare('UPDATE ticket_labels SET deleted_at=? WHERE id=?').run('2026-12-01T10:00:00Z','env-water');
const promote=(id,revision,actionId='develop')=>post(hub,{action:'create-child-ticket',id,revision,actionId});
assert.equal((await promote(parentId,99)).status,409);
assert.equal((await promote(parentId,1,'done')).status,400);
globalThis.qaUser={id:'reader',displayName:'Lecteur',role:'reader'};
assert.equal((await promote(parentId,1)).status,403);
globalThis.qaUser={id:'admin',displayName:'QSSE',role:'admin'};globalThis.qaAllowed=false;
assert.equal((await promote(parentId,1)).status,403);
globalThis.qaAllowed=true;
db.exec(`CREATE TRIGGER test_rank_rollback BEFORE INSERT ON hub_notifications WHEN new.title='Nouveau ticket · Vérifier le captage'
 BEGIN SELECT RAISE(ABORT,'Test transaction'); END;`);
const reportError=console.error;
try{console.error=()=>{};assert.equal((await promote(parentId,1)).status,503);}
finally{console.error=reportError;db.exec('DROP TRIGGER test_rank_rollback');}
assert.equal(findTicket(parentId).revision,1);
assert.equal(db.prepare("SELECT count(*) n FROM hub_tickets WHERE json_extract(data,'$.parentAction.ticketId')=?").get(parentId).n,0);
const created=await promote(parentId,1);assert.equal(created.status,200,await created.clone().text());
const {id:childId}=await created.json();
let child=findTicket(childId);
parent=findTicket(parentId);
assert.deepEqual(child.data.parentAction,{ticketId:parentId,actionId:'develop'});
assert.equal(parent.revision,2);
assert.equal(parent.data.actions[0].childTicketId,childId);
assert.equal(child.data.title,'Vérifier le captage');
assert.equal(child.data.pilot,'admin');assert.equal(child.data.due,'2026-12-18');
assert.deepEqual(child.data.topicTags,['env-spill']);assert.deepEqual(child.data.locationTags,['place-maris-51']);
assert.deepEqual(await (await promote(parentId,1)).json(),{id:childId,created:false});
assert.equal(db.prepare("SELECT count(*) n FROM hub_notifications WHERE href=?").get('/tickets?id='+childId).n,1);
assert.equal((await getHub('scope=ticket&id='+childId)).relations.parent.id,parentId);
assert.equal((await getHub('scope=ticket&id='+parentId)).relations.children[0].id,childId);
assert.deepEqual((await getHub('scope=tickets&rank=2')).rows.map(row=>row.id),[childId]);
assert.ok((await getHub('scope=tickets&rank=1')).rows.every(row=>!row.data.parentAction));
assert.equal((await modify(parent,{...parent.data,actions:parent.data.actions.slice(1)})).status,409);
assert.equal((await modify(parent,{...parent.data,status:'Clôturé',actions:parent.data.actions.map(task=>({...task,done:true}))})).status,409);
assert.equal((await modify(child,{...child.data,teams:['rh']})).status,409);
assert.equal((await modify(child,{...child.data,teams:['maintenance']})).status,200);
globalThis.qaUser={id:'editor',displayName:'QSSE',role:'editor'};
assert.deepEqual((await getHub('scope=ticket&id='+parentId)).relations.children,[]);
globalThis.qaUser={id:'admin',displayName:'QSSE',role:'admin'};
child=findTicket(childId);
assert.equal((await modify(child,{...child.data,due:'2026-12-20',actions:[{id:'sub',title:'Contrôler le débit',pilot:'',done:false,due:''}]})).status,200);
assert.equal(findTicket(parentId).data.actions[0].due,'2026-12-20');
child=findTicket(childId);
assert.equal((await promote(childId,child.revision,'sub')).status,400);
assert.equal((await modify(child,{...child.data,status:'Clôturé',actions:child.data.actions.map(task=>({...task,done:true}))})).status,200);
parent=findTicket(parentId);
assert.equal(parent.data.actions[0].done,true);
assert.equal(parent.data.actions[1].id,'done');
assert.equal((await modify(parent,{...parent.data,status:'Clôturé'})).status,200);
child=findTicket(childId);
assert.equal((await modify(child,{...child.data,status:'En cours'})).status,409);
parent=findTicket(parentId);
assert.equal((await modify(parent,{...parent.data,status:'En cours'})).status,200);
assert.equal((await modify(child,{...child.data,status:'En cours',parentAction:undefined})).status,200);
assert.equal(findTicket(parentId).data.actions[0].done,false);
assert.equal(findTicket(childId).data.parentAction.ticketId,parentId);
console.log('Tickets de rang 2 et cotation P22 : liens, droits, cohérence du statut, priorité et notifications vérifiés.');
console.log('Ticket label persistence: save, removal and cross-theme rejection passed through the ticket API.');
console.log('Plan : cotation, moyens, droits, efficacité QSSE, historique et tickets sans doublons vérifiés. Archivage : clôture requise, accès, conservation et restauration vérifiés.');
}finally{db.close();fs.rmSync(dir,{recursive:true,force:true})}
