import assert from 'node:assert/strict';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import ts from 'typescript';import {DatabaseSync} from 'node:sqlite';
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'polytechs-gmao-')),db=new DatabaseSync(':memory:');
fs.writeFileSync(path.join(dir,'prevention-documents.mjs'),'export const planAccess=async()=>null;');
function stmt(sql,args=[]){return {bind(...v){return stmt(sql,v)},async first(){return db.prepare(sql).get(...args)||null},async all(){return {results:db.prepare(sql).all(...args)}},async run(){return {meta:{changes:Number(db.prepare(sql).run(...args).changes)}}}}}
globalThis.gmaoDb={prepare:stmt,async batch(ss){db.exec('BEGIN');try{const out=[];for(const s of ss)out.push(await s.run());db.exec('COMMIT');return out}catch(e){db.exec('ROLLBACK');throw e}}};
const users={admin:{id:'admin',username:'admin',displayName:'Admin',role:'admin'},tech:{id:'tech',username:'tech',displayName:'Technicien',role:'editor'},requester:{id:'requester',username:'requester',displayName:'Demandeur',role:'editor'},other:{id:'other',username:'other',displayName:'Autre service',role:'editor'},reader:{id:'reader',displayName:'Lecteur',role:'reader'}};
globalThis.gmaoUser=users.admin;globalThis.gmaoOrigin=true;
const blobs=new Map();globalThis.gmaoBucket={async put(k,v){blobs.set(k,v)},async delete(k){blobs.delete(k)},async get(k){return blobs.has(k)?{body:blobs.get(k)}:null}};
function compile(name,filename){let s=fs.readFileSync(filename,'utf8');for(const [a,b] of [['./team-access','./teams.mjs'],['./prevention-documents','./prevention-documents.mjs'],['@/lib/notification-access','./notification-access.mjs'],['@/lib/ticket-labels','./ticket-labels.mjs'],['@/lib/ticket-rating','./ticket-rating.mjs'],['./quality-actions','./quality-actions.mjs'],['./hub','./hub.mjs'],['@/lib/document-file','./document-file.mjs'],['@/db/raw','./raw.mjs'],['@/lib/access','./access.mjs'],['@/lib/team-access','./teams.mjs'],['@/lib/gmao-server','./gmao-server.mjs'],['@/lib/gmao','./gmao.mjs'],['@/lib/hub','./hub.mjs'],['@/app/api/ged/route','./ged.mjs'],['@/app/api/gmao/route','./route.mjs'],['./team-access','./teams.mjs'],['./hub','./hub.mjs']])s=s.replaceAll("'"+a+"'","'"+b+"'");fs.writeFileSync(path.join(dir,name+'.mjs'),ts.transpileModule(s,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText)}
try{
fs.writeFileSync(path.join(dir,'raw.mjs'),'export const database=()=>globalThis.gmaoDb;export const bucket=()=>globalThis.gmaoBucket;');
fs.writeFileSync(path.join(dir,'access.mjs'),`export const checkOrigin=()=>globalThis.gmaoOrigin;export const requireRole=async(req,role)=>role==='editor'&&globalThis.gmaoUser.role==='reader'?{error:Response.json({error:'reader'},{status:403})}:{user:globalThis.gmaoUser};`);
fs.writeFileSync(path.join(dir,'ged.mjs'),`export const GET=async()=>Response.json({error:'inaccessible'},{status:404});`);
compile('notification-access','lib/notification-access.ts');compile('ticket-labels','lib/ticket-labels.ts');compile('document-file','lib/document-file.ts');compile('teams','lib/team-access.ts');compile('hub','lib/hub.ts');compile('quality-actions','lib/quality-actions.ts');compile('ticket-rating','lib/ticket-rating.ts');compile('gmao','lib/gmao.ts');compile('gmao-server','lib/gmao-server.ts');compile('route','app/api/gmao/route.ts');compile('hub-route','app/api/hub/route.ts');compile('file-route','app/api/ticket-files/route.ts');
db.exec(`PRAGMA foreign_keys=ON;CREATE TABLE teams(id TEXT PRIMARY KEY,name TEXT,rank INTEGER,parent_id TEXT);CREATE TABLE team_access(team_id TEXT,restricted INTEGER);CREATE TABLE team_members(team_id TEXT,user_id TEXT,level TEXT);CREATE TABLE users(id TEXT PRIMARY KEY,username TEXT,display_name TEXT,role TEXT);CREATE TABLE hub_tickets(id TEXT PRIMARY KEY,data TEXT,revision INTEGER,created_at TEXT,updated_at TEXT,author TEXT);CREATE TABLE hub_comments(id TEXT PRIMARY KEY,ticket_id TEXT,body TEXT,author_id TEXT,author TEXT,created_at TEXT);CREATE TABLE hub_notifications(id TEXT PRIMARY KEY,user_id TEXT,title TEXT,href TEXT,seen INTEGER,created_at TEXT);CREATE TABLE hub_files(id TEXT PRIMARY KEY,ticket_id TEXT,name TEXT,mime TEXT,size INTEGER,author TEXT,created_at TEXT);INSERT INTO teams VALUES('maintenance','Maintenance',2,'direction'),('production','Production',2,'direction'),('rd','R&D',2,'direction');INSERT INTO team_access VALUES('maintenance',1),('production',1),('rd',1);INSERT INTO team_members VALUES('maintenance','tech','contributor'),('production','requester','contributor'),('rd','other','contributor');`);
for(const u of Object.values(users))db.prepare('INSERT INTO users VALUES(?,?,?,?)').run(u.id,u.username||u.id,u.displayName,u.role);
db.exec(fs.readFileSync('drizzle/0016_chubby_the_santerians.sql','utf8').replaceAll('--> statement-breakpoint',''));
const api=await import(path.join(dir,'route.mjs')),hub=await import(path.join(dir,'hub-route.mjs')),file=await import(path.join(dir,'file-route.mjs')),lib=await import(path.join(dir,'gmao.mjs'));
const post=(handler,b)=>handler.POST(new Request('https://example.test/api',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)}));
async function result(b,status=200){const r=await post(api,b),v=await r.json();assert.equal(r.status,status,JSON.stringify(v));return v}
const row=(kind,id)=>{const r=db.prepare('SELECT * FROM gmao_'+kind+' WHERE id=?').get(id);return {...r,data:JSON.parse(r.data)}};
async function editOrder(id,patch){const r=row('orders',id);return result({operation:'order',id,revision:r.revision,data:{...r.data,...patch}})}
async function step(id,to,status=200){return result({operation:'transition',id,revision:row('orders',id).revision,to,note:'Résultat contrôlé'},status)}
assert.deepEqual(lib.planDates({...lib.newPlan(),active:true,start:'2028-01-31'},'2028-01-01','2028-03-31'),['2028-01-31','2028-02-29','2028-03-31']);
globalThis.gmaoOrigin=false;await result({operation:'request'},403);globalThis.gmaoOrigin=true;globalThis.gmaoUser=users.reader;await result({operation:'request'},403);
globalThis.gmaoUser=users.requester;await result({operation:'asset',id:'',revision:0,data:lib.newAsset()},403);await result({operation:'request',data:{...lib.newOrder(),teamId:'rd',title:'Test',description:'Test'}},403);
const request=await result({operation:'request',data:{...lib.newOrder(),title:'Fuite sur pompe',description:'Fuite constatée',status:'Clôturée',requesterId:'admin'}}),id=request.id;
assert.equal(row('orders',id).data.status,'À qualifier');assert.equal(row('orders',id).data.requesterId,'requester');await step(id,'À planifier',403);
assert.equal((await post(hub,{action:'comment',ticketId:request.ticketId,body:'Photo à suivre',recipients:[]})).status,200);
const f=new FormData();f.set('ticketId',request.ticketId);f.set('file',new File(['%PDF-test'],'constat.pdf'));assert.equal((await file.POST(new Request('https://example.test/api',{method:'POST',body:f}))).status,200);
let t=db.prepare('SELECT * FROM hub_tickets WHERE id=?').get(request.ticketId);assert.equal((await post(hub,{action:'ticket',id:t.id,revision:t.revision,data:{...JSON.parse(t.data),status:'En cours'}})).status,409);
assert.equal((await (await hub.GET(new Request('https://example.test/api?scope=ticket&id='+t.id))).json()).gmaoContributor,true);
globalThis.gmaoUser=users.other;assert.equal((await api.GET(new Request('https://example.test/api?id='+id))).status,404);assert.equal((await post(hub,{action:'comment',ticketId:request.ticketId,body:'Interdit',recipients:[]})).status,403);
globalThis.gmaoUser=users.tech;await step(id,'À planifier');await step(id,'En cours',400);await editOrder(id,{technicianId:'tech',scheduled:'2026-10-02',safety:'Consigner et vérifier l’absence d’énergie'});assert.equal((await file.GET(new Request('https://example.test/api?id='+db.prepare('SELECT id FROM hub_files').get().id))).status,200);await step(id,'Planifiée');await step(id,'En cours');await step(id,'À vérifier',400);
await editOrder(id,{report:'Joint remplacé',result:'Contrôle sans fuite',hours:1.5,externalCost:null});await step(id,'À vérifier');
globalThis.gmaoUser=users.requester;await step(id,'Clôturée');assert.equal(row('orders',id).data.closedBy,'Demandeur');const closedTicket=db.prepare('SELECT * FROM hub_tickets WHERE id=?').get(t.id);assert.equal((await post(hub,{action:'ticket',id:closedTicket.id,revision:closedTicket.revision,data:{...JSON.parse(closedTicket.data),actions:[{id:'new-task',title:'Rouvrir sans GMAO',done:false,pilot:'tech',due:''}]}})).status,400);assert.equal(JSON.parse(db.prepare('SELECT data FROM hub_tickets WHERE id=?').get(t.id).data).status,'Clôturé');
globalThis.gmaoUser=users.tech;const locked=db.prepare('SELECT * FROM hub_tickets WHERE id=?').get(t.id);assert.equal((await post(hub,{action:'ticket',id:locked.id,revision:locked.revision,data:{...JSON.parse(locked.data),actions:[{id:'new-task',title:'Ajout après clôture',done:true,pilot:'tech',due:''}]}})).status,409);await result({operation:'reopen',id,revision:row('orders',id).revision,note:''},400);await result({operation:'reopen',id,revision:row('orders',id).revision,note:'Fuite revenue'});assert.equal(row('orders',id).data.closedAt,'');
const old=row('orders',id);await editOrder(id,{priority:'Haute'});await result({operation:'order',id,revision:old.revision,data:old.data},409);
const a=await result({operation:'asset',id:'',revision:0,data:{...lib.newAsset(),code:'P-01',name:'Pompe',teamId:'production'}});await result({operation:'asset',id:a.id,revision:1,data:{...row('assets',a.id).data,parentId:a.id}},400);await result({operation:'asset',id:'',revision:0,data:{...row('assets',a.id).data}},409);
const p=await result({operation:'plan',id:'',revision:0,data:{...lib.newPlan(),name:'Contrôle mensuel',assetId:a.id,start:'2026-10-01',technicianId:'tech',tasks:['Vérifier le joint','Vérifier les vibrations']}});
let generation=await result({operation:'generate',from:'2026-10-01',to:'2026-11-30'});assert.equal(generation.created,2);generation=await result({operation:'generate',from:'2026-10-01',to:'2026-11-30'});assert.equal(generation.created,0);assert.equal(generation.existing,2);await result({operation:'generate',from:'2026-10-01',to:'2027-01-01'},400);
await result({operation:'plan',id:p.id,revision:1,data:{...row('plans',p.id).data,start:'2026-10-02'}},400);const preventive=db.prepare('SELECT id FROM gmao_orders WHERE plan_id=? ORDER BY occurrence').get(p.id).id;await editOrder(preventive,{safety:'Consignation',report:'Contrôlé',result:'Conforme',hours:1});await step(preventive,'En cours');await step(preventive,'À vérifier',400);const checklist=row('orders',preventive).data.checklist.map(c=>({...c,done:true}));await editOrder(preventive,{checklist});await step(preventive,'À vérifier');
await result({operation:'part',id:'',revision:0,data:{...lib.newPart(),code:'J-01',name:'Joint'}},400);const part=await result({operation:'part',id:'',revision:0,quantity:2.5,data:{...lib.newPart(),code:'J-01',name:'Joint',minimum:1}});await result({operation:'stock',partId:part.id,revision:1,kind:'Sortie intervention',amount:3,orderId:id,note:'Test'},400);await result({operation:'stock',partId:part.id,revision:1,kind:'Sortie intervention',amount:.5,orderId:id,note:'Joint changé'});assert.equal(row('parts',part.id).quantity,2);assert.equal(db.prepare('SELECT unit_cost FROM gmao_movements WHERE order_id=?').get(id).unit_cost,null);await result({operation:'stock',partId:part.id,revision:1,kind:'Entrée',amount:1,note:'Livraison'},409);await result({operation:'stock',partId:part.id,revision:2,kind:'Ajustement',amount:0,note:'Inventaire : plus de stock'});assert.equal(row('parts',part.id).quantity,0);
await result({operation:'part',id:part.id,revision:3,data:{...row('parts',part.id).data,name:'Joint standard'},quantity:100});assert.equal(row('parts',part.id).quantity,0);
await step(preventive,'Clôturée');await result({operation:'stock',partId:part.id,revision:4,kind:'Sortie intervention',amount:1,orderId:preventive,note:'Test'},400);
assert.ok(db.prepare('SELECT count(*) n FROM gmao_history WHERE entity_id=?').get(id).n>5);assert.ok(db.prepare('SELECT count(*) n FROM hub_notifications WHERE user_id=?').get('requester').n>=2);
// A ticket edit racing between read and transaction must abort the GMAO mutation without losing the edit.
const origBatch=globalThis.gmaoDb.batch;let raced=false;globalThis.gmaoDb.batch=async ss=>{if(!raced){raced=true;db.prepare('UPDATE hub_tickets SET revision=revision+1 WHERE id=?').run(request.ticketId)}return origBatch(ss)};const before=row('orders',id);await result({operation:'order',id,revision:before.revision,data:{...before.data,title:'Tentative simultanée'}},409);assert.equal(row('orders',id).data.title,before.data.title);globalThis.gmaoDb.batch=origBatch;
db.exec("INSERT INTO teams VALUES('rh','RH',2,'direction');INSERT INTO team_access VALUES('rh',0)");const secretTicket={...lib.newOrder(),...{title:'Secret RH',teams:['rh','maintenance'],actions:[],responsibles:[],category:'Qualité',status:'Ouvert',pilot:'',due:''}};db.prepare('INSERT INTO hub_tickets VALUES(?,?,1,?,?,?)').run('rh-secret',JSON.stringify(secretTicket),'2026','2026','Admin');db.prepare('INSERT INTO hub_files VALUES(?,?,?,?,?,?,?)').run('rh-file','rh-secret','secret.pdf','application/pdf',5,'Admin','2026');db.prepare('INSERT INTO hub_notifications VALUES(?,?,?,?,0,?)').run('rh-notification','tech','Secret RH','/tickets?id=rh-secret','2026');globalThis.gmaoUser=users.tech;assert.equal((await hub.GET(new Request('https://example.test/api?scope=ticket&id=rh-secret'))).status,403);assert.equal((await file.GET(new Request('https://example.test/api?id=rh-file'))).status,403);const rhList=await (await hub.GET(new Request('https://example.test/api?scope=tickets'))).json();assert.ok(!rhList.rows.some(r=>r.id==='rh-secret'));const rhOverview=await (await hub.GET(new Request('https://example.test/api?scope=overview-stats&team=maintenance'))).json();assert.ok(!rhOverview.recent.some(r=>r.id==='rh-secret'));const rhNotifs=await (await hub.GET(new Request('https://example.test/api?scope=notifications'))).json();assert.ok(!rhNotifs.notifications.some(r=>r.id==='rh-notification'));db.prepare('INSERT INTO team_members VALUES(?,?,?)').run('rh','tech','viewer');assert.equal((await hub.GET(new Request('https://example.test/api?scope=ticket&id=rh-secret'))).status,200);assert.equal((await post(hub,{action:'comment',ticketId:'rh-secret',body:'Interdit en consultation',recipients:[]})).status,403);db.prepare('DELETE FROM team_members WHERE team_id=? AND user_id=?').run('rh','tech');assert.equal((await hub.GET(new Request('https://example.test/api?scope=ticket&id=rh-secret'))).status,403);console.log('RH : service fermé même si configuré ouvert, ticket multiservice, accès direct, fichiers, statistiques, notifications, consultation sans modification et retrait immédiat des droits vérifiés.');
// An RH-linked intervention stays confidential through planning, conversion and stock history.
globalThis.gmaoUser=users.admin;
const rhAsset=await result({operation:'asset',id:'',revision:0,data:{...lib.newAsset(),code:'RH-TEST',name:'Équipement RH',teamId:'rh'}});
const rhPlan=await result({operation:'plan',id:'',revision:0,data:{...lib.newPlan(),name:'Plan RH',assetId:rhAsset.id,start:'2026-10-01',tasks:['Contrôle']}});
const rhOrder=await result({operation:'from-ticket',ticketId:'rh-secret',data:{...lib.newOrder(),teamId:'production'}});
assert.equal(row('orders',rhOrder.id).data.teamId,'rh','Conversion must preserve RH scope');
await result({operation:'stock',partId:part.id,revision:4,kind:'Entrée',amount:2,note:'Livraison'});
await result({operation:'stock',partId:part.id,revision:5,kind:'Sortie intervention',amount:1,orderId:rhOrder.id,note:'Détail RH confidentiel'});
db.prepare('INSERT INTO hub_tickets VALUES(?,?,1,?,?,?)').run('prod-link',JSON.stringify({...secretTicket,teams:['production'],title:'Demande initiale'}),'2026','2026','Admin');
await result({operation:'from-ticket',ticketId:'prod-link',data:{...lib.newOrder(),assetId:rhAsset.id}});
assert.ok(JSON.parse(db.prepare("SELECT data FROM hub_tickets WHERE id='prod-link'").get().data).teams.includes('rh'));
await result({operation:'plan',id:'',revision:0,data:{...row('plans',rhPlan.id).data,technicianId:'tech'}},400);
const historicalRepair=fs.readFileSync('drizzle/0041_gmao_rh_scope.sql','utf8');
db.prepare("UPDATE gmao_orders SET data=json_set(data,'$.teamId','production') WHERE id=?").run(rhOrder.id);
db.exec(historicalRepair);
assert.equal(row('orders',rhOrder.id).data.teamId,'rh');
db.prepare("UPDATE hub_tickets SET data=json_set(data,'$.teams',json('[\"maintenance\"]')) WHERE id='rh-secret'").run();
db.exec(historicalRepair);
assert.ok(JSON.parse(db.prepare("SELECT data FROM hub_tickets WHERE id='rh-secret'").get().data).teams.includes('rh'));
db.exec("DELETE FROM team_members WHERE user_id='tech' AND team_id='rh'");
globalThis.gmaoUser=users.tech;
assert.equal((await api.GET(new Request('https://example.test/api?id='+rhOrder.id))).status,404);
db.prepare('INSERT INTO hub_notifications VALUES(?,?,?,?,0,?)').run('rh-order-notice','tech','Demande RH','/maintenance?order='+rhOrder.id,'2026');
const afterRevocation=await (await hub.GET(new Request('https://example.test/api?scope=notifications'))).json();
assert.ok(!afterRevocation.notifications.some(n=>n.id==='rh-order-notice'));
const stockHistory=await (await api.GET(new Request('https://example.test/api?kind=part&id='+part.id))).json();
assert.ok(!stockHistory.movements.some(m=>m.order_id===rhOrder.id));
await result({operation:'stock',partId:part.id,revision:6,kind:'Sortie intervention',amount:1,orderId:rhOrder.id,note:'Interdit'},403);
await result({operation:'plan',id:rhPlan.id,revision:1,data:{...row('plans',rhPlan.id).data,assetId:a.id}},403);
await result({operation:'generate',planId:rhPlan.id,from:'2026-10-01',to:'2026-10-31'},403);
await result({operation:'generate',from:'2026-10-01',to:'2026-10-31'});
assert.equal(db.prepare('SELECT count(*) n FROM gmao_orders WHERE plan_id=?').get(rhPlan.id).n,0);
globalThis.gmaoUser=users.admin;
assert.equal((await result({operation:'generate',planId:rhPlan.id,from:'2026-10-01',to:'2026-10-31'})).created,1);
// Context targeting is applied on the server, including for administrators and parent teams.
globalThis.gmaoUser=users.admin;
db.exec("INSERT INTO teams VALUES('direction','Direction',1,NULL);CREATE TABLE hub_communications(id TEXT PRIMARY KEY,data TEXT,revision INTEGER,created_at TEXT,updated_at TEXT,author TEXT);CREATE TABLE hub_routines(id TEXT PRIMARY KEY,data TEXT,revision INTEGER,updated_at TEXT);CREATE TABLE hub_runs(id TEXT,routine_id TEXT,date TEXT,data TEXT);");
for(const [key,teams] of [['prod',['production']],['rd',['rd']],['shared',['production','rd']]]){
 const data={title:key,teams,actions:[],responsibles:[],category:'Qualité',status:'Ouvert',pilot:'',due:''};
 db.prepare('INSERT INTO hub_tickets VALUES(?,?,1,?,?,?)').run('scope-'+key,JSON.stringify(data),'2027','2027','Admin');
 db.prepare('INSERT INTO hub_communications VALUES(?,?,1,?,?,?)').run(key,JSON.stringify({...data,body:key,sourceTeam:'maintenance'}),'2027','2027','Admin');
 db.prepare('INSERT INTO hub_routines VALUES(?,?,1,?)').run(key,JSON.stringify({...data,active:true,start:'2027-01-01',repeat:'none',questions:[]}),'2027');
}
const getScope=async query=>hub.GET(new Request('https://example.test/api?'+query));
for(const team of ['production','rd']){
 const tickets=await (await getScope('scope=tickets&team='+team)).json();assert.ok(tickets.rows.every(r=>r.data.teams.includes(team)));assert.ok(tickets.rows.some(r=>r.id==='scope-shared'));
 const messages=await (await getScope('scope=communications&team='+team)).json();assert.equal(messages.rows.length,2);assert.ok(messages.rows.every(r=>r.data.teams.includes(team)));
 const routines=await (await getScope('scope=routines&from=2027-01-01&to=2027-01-31&team='+team)).json();assert.equal(routines.routines.length,2);
}
assert.equal((await getScope('scope=ticket&id=scope-rd&team=production')).status,404);
assert.equal((await getScope('scope=run&id=rd&date=2027-01-01&team=production')).status,404);
assert.equal((await (await getScope('scope=communications&team=maintenance')).json()).rows.length,0,'An emitter is not automatically a recipient');
assert.deepEqual((await (await getScope('scope=overview-stats&team=direction&children=1')).json()).recent,[],'Hierarchy does not imply targeting');
globalThis.gmaoUser=users.requester;
assert.equal((await getScope('scope=communications&team=rd')).status,403);
assert.equal((await getScope('scope=tickets&team=rd')).status,403);
assert.equal((await getScope('scope=tickets&team=unknown')).status,403);
console.log('Team context: server-filtered tickets, communications, routines, direct links, shared recipients, parent isolation and unauthorized services passed.');
// A user fills existing actions but cannot change structure or publish team content.
db.prepare("UPDATE team_members SET level='user' WHERE team_id='production' AND user_id='requester'").run();globalThis.gmaoUser=users.requester;
const fillTicket={title:'À réaliser',description:'',category:'Qualité',teams:['production'],pilot:'requester',due:'',status:'Ouvert',responsibles:[],actions:[{id:'a',title:'Faire',done:false,pilot:'requester',due:''}]};
db.prepare('INSERT INTO hub_tickets VALUES(?,?,1,?,?,?)').run('fill-ticket',JSON.stringify(fillTicket),'2027','2027','Admin');
assert.equal((await post(hub,{action:'ticket',id:'fill-ticket',revision:1,data:{...fillTicket,title:'Interdit'}})).status,403);
assert.equal((await post(hub,{action:'ticket',id:'fill-ticket',revision:1,data:{...fillTicket,actions:[{...fillTicket.actions[0],done:true}]}})).status,200);
assert.equal((await post(hub,{action:'comment',ticketId:'fill-ticket',body:'Fait',recipients:[]})).status,200);
assert.equal((await post(hub,{action:'ticket',data:fillTicket})).status,403);
assert.equal((await post(hub,{action:'communication',data:{title:'Interdit',body:'Texte',teams:['production'],sourceTeam:'production'}})).status,403);
assert.equal((await post(hub,{action:'archive-ticket',id:'fill-ticket',revision:2,archive:true})).status,403);
db.exec("ALTER TABLE hub_runs ADD COLUMN revision INTEGER;ALTER TABLE hub_runs ADD COLUMN author TEXT;ALTER TABLE hub_runs ADD COLUMN updated_at TEXT;CREATE TABLE hub_run_history(run_id TEXT,revision INTEGER,snapshot TEXT,author TEXT,saved_at TEXT,PRIMARY KEY(run_id,revision));");
assert.equal((await post(hub,{action:'run',routineId:'prod',date:'2027-01-01',revision:0,data:{answers:[],notes:'Contrôle réalisé',completed:true}})).status,200);
const ownIntervention=await hub.GET(new Request('https://example.test/api?scope=ticket&id='+request.ticketId));const ownData=await ownIntervention.json();assert.equal(ownData.gmaoContributor,false,'A data-entry role must not inherit structural GMAO ticket editing through requester identity');
console.log('User role: action completion and comments allowed; ticket structure, creation, communications and archive denied.');
// Search/pagination must reach older records beyond the original 500-row cap.
for(let i=0;i<520;i++)db.prepare('INSERT INTO hub_tickets VALUES(?,?,1,?,?,?)').run('page-'+i,JSON.stringify({...fillTicket,title:i===519?'Écart ancien introuvable':'Pagination '+i}),'2020','2020','Admin');
let pageResult=await (await getScope('scope=tickets&page=0&search=ecart%20ancien')).json();assert.equal(pageResult.total,1);assert.equal(pageResult.rows[0].id,'page-519');
pageResult=await (await getScope('scope=tickets&page=1&search=Pagination')).json();assert.equal(pageResult.total,519);assert.equal(pageResult.rows.length,15);assert.equal(pageResult.pages,35);
const page0=await (await getScope('scope=tickets&page=0&search=Pagination')).json();assert.ok(pageResult.rows.every(r=>!page0.rows.some(first=>first.id===r.id)));
assert.equal((await (await getScope('scope=tickets&page=0&search=Secret%20RH')).json()).total,0,'Hidden data must never appear in search totals');
for(let i=0;i<510;i++)db.prepare('INSERT INTO hub_communications VALUES(?,?,1,?,?,?)').run('msg-'+i,JSON.stringify({title:i===509?'Ancienne note':'Message '+i,body:'Information',teams:['production'],sourceTeam:'maintenance'}),'2020','2020','Admin');
const messageSearch=await (await getScope('scope=communications&page=0&search=ancienne&source=maintenance')).json();assert.equal(messageSearch.total,1);assert.equal(messageSearch.rows[0].id,'msg-509');
console.log('Pagination/search: older than 500 records, accent folding, totals, stable pages, communications and RH isolation passed.');

const addBoardTicket=db.prepare('INSERT INTO hub_tickets VALUES(?,?,1,?,?,?)');
for(const [id,patch] of [
 ['dashboard-overdue',{due:'2000-01-01'}],
 ['dashboard-verify',{status:'À vérifier'}],
 ['dashboard-future',{due:'2100-01-01'}],
 ['dashboard-archive',{due:'1999-01-01',status:'Clôturé',archivedAt:'2000-01-01'}],
 ['dashboard-rh',{due:'1998-01-01',teams:['production','rh']}],
]){
 addBoardTicket.run(id,JSON.stringify({...fillTicket,...patch,title:id}),'2000','2000','Admin');
}
const snapshot=await (await getScope('scope=overview-stats&team=production')).json();
assert.equal(snapshot.priorities[0].id,'dashboard-overdue');
assert.ok(snapshot.priorities.findIndex(row=>row.id==='dashboard-verify')>0);
assert.ok(!snapshot.recent.some(row=>row.id==='dashboard-overdue'),'Priorities include older tickets outside the recent list');
assert.ok(snapshot.priorities.every(row=>!['dashboard-archive','dashboard-rh'].includes(row.id)));
assert.equal(snapshot.counts.Qualité.closed,1,'Archived tickets remain in historical indicators');
const ticketStats=(await (await getScope('scope=tickets&team=production&page=0')).json()).stats;
assert.deepEqual(snapshot.totals,{open:ticketStats.open,late:ticketStats.late,verify:ticketStats.verify});
assert.equal((await getScope('scope=overview-stats&team=rh')).status,403);

const addBoardMessage=db.prepare('INSERT INTO hub_communications VALUES(?,?,1,?,?,?)');
for(const [id,published,updated,teams] of [
 ['dashboard-old','2000','2028',['production']],
 ['dashboard-new','2028','2028',['production']],
 ['dashboard-confidential','2029','2029',['production','rh']],
]){
 addBoardMessage.run(id,JSON.stringify({title:id,body:'Information',sourceTeam:'production',teams}),published,updated,'Admin');
}
const messagesScope='scope=communications&team=production&page=0&sort=published';
const localFeed=await (await getScope(messagesScope+'&source=production')).json();
assert.deepEqual(localFeed.rows.map(row=>row.id),['dashboard-new','dashboard-old']);
const otherFeed=await (await getScope(messagesScope+'&excludeSource=production')).json();
assert.ok(otherFeed.rows.length&&otherFeed.rows.every(row=>row.data.sourceTeam==='maintenance'));
console.log('Dashboard: separate communication feeds, due priorities, complete counts, archives and RH access passed.');
console.log('GMAO : droits par service, demandes/tickets/fichiers, workflow et contrôle, historique, conflits concurrents, préventif sans doublons, fin de mois et stock fractionnaire vérifiés.');
}finally{db.close();fs.rmSync(dir,{recursive:true,force:true})}
