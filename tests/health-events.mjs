import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import {DatabaseSync} from 'node:sqlite';
import ts from 'typescript';

const require=createRequire(import.meta.url);
function load(file,imports={}){
 const {outputText}=ts.transpileModule(fs.readFileSync(file,'utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
 });
 const exports={};
 new Function('exports','require',outputText)(exports,name=>imports[name]||require(name));
 return exports;
}

const sqlite=new DatabaseSync(':memory:');
sqlite.exec(`
 CREATE TABLE users(id TEXT PRIMARY KEY);
 CREATE TABLE teams(id TEXT PRIMARY KEY);
 CREATE TABLE team_access(team_id TEXT,restricted INTEGER);
 CREATE TABLE team_members(team_id TEXT,user_id TEXT,level TEXT);
 INSERT INTO teams VALUES ('qsse'),('rh');
 INSERT INTO team_members VALUES ('qsse','editor','contributor');
 CREATE TABLE records(id TEXT PRIMARY KEY,title TEXT,kind TEXT,domain TEXT,status TEXT,priority TEXT,owner TEXT,due TEXT,description TEXT,url TEXT,details TEXT,created TEXT,updated TEXT,revision INTEGER,source_id TEXT);
 CREATE TABLE record_deletions(record_id TEXT);
 CREATE TABLE record_history(id TEXT PRIMARY KEY,record_id TEXT,revision INTEGER,snapshot TEXT,saved_at TEXT);
 CREATE TABLE hub_tickets(id TEXT PRIMARY KEY,data TEXT,revision INTEGER,created_at TEXT,updated_at TEXT,author TEXT);
`);
sqlite.exec(fs.readFileSync('drizzle/0029_ticket_labels.sql','utf8'));
sqlite.exec(fs.readFileSync('drizzle/0050_ticket_label_removal.sql','utf8'));
function prepare(sql){
 const statement=sqlite.prepare(sql);
 const bind=(...params)=>({run:()=>({meta:{changes:statement.run(...params).changes}}),all:()=>({results:statement.all(...params)}),first:()=>statement.get(...params)});
 return {...bind(),bind};
}
let beforeBatch;
const db={prepare,async batch(statements){
 beforeBatch?.();beforeBatch=undefined;
 sqlite.exec('BEGIN');
 try{const result=statements.map(statement=>statement.run());sqlite.exec('COMMIT');return result}
 catch(error){sqlite.exec('ROLLBACK');throw error}
}};
let user={role:'admin',id:'admin',displayName:'Administrateur'};
let accessHealth=true,accessTickets=true,accessHazards=true;
const modules=load('lib/modules.ts');
const events=load('lib/health-events.ts',{'./modules':modules});
const hub=load('lib/hub.ts');
const workflows=load('lib/workflows.ts',{'./modules':modules,'./prevention-rules':load('lib/prevention-rules.ts')});
const teamAccess=load('lib/team-access.ts',{'@/db/raw':{database:()=>db}});
const healthFollowup=load('lib/health-ticket-followup.ts',{'@/lib/hub':hub,'@/lib/team-access':teamAccess,
 '@/lib/gmao-server':{gmaoTicketReader:async()=>false}});
const dashboard={...load('lib/unit-dashboard.ts'),parisToday:()=> '2026-11-17'};
const bird=load('lib/bird-pyramid.ts',{'./health-events':events,'./hub':hub,'./unit-dashboard':dashboard});
const deps={'@/db/raw':{database:()=>db},'@/lib/health-events':events,'@/lib/hub':hub,
 '@/lib/bird-pyramid':bird,'@/lib/unit-dashboard':dashboard,
 '@/lib/workflows':{...workflows,dateToday:()=> '2026-11-17',dateValid:hub.validDate},
 '@/lib/health-ticket-followup':healthFollowup,
 '@/lib/prevention-control':{},
 '@/lib/access':{checkOrigin:request=>request.headers.get('origin')==='https://example.test',
  requireRole:async(request,role)=>user.role==='reader'||role==='admin'&&user.role!=='admin'
   ?{error:Response.json({}, {status:403})}:{user}},
 '@/lib/record-access':{recordAccess:async()=>({id,kind})=>id!=='inaccessible'&&(kind==='Accidents du travail'?accessHealth:accessHazards)},
 '@/lib/team-access':{teamsAllowed:async()=>accessTickets},
};
const importer=load('app/api/records/health-import/route.ts',deps);
const ticketLink=load('app/api/records/health-ticket/route.ts',deps);
const recordsRoute=load('app/api/records/route.ts',deps);
const pyramid=load('app/api/records/health-pyramid/route.ts',deps);
const getPyramid=()=>pyramid.GET(new Request('https://example.test'));
const post=(route,body,origin='https://example.test')=>route.POST(new Request('https://example.test',{method:'POST',
 headers:{'Content-Type':'application/json',Origin:origin},body:JSON.stringify(body)}));
const row={sheet:'1ers soins',row:52,date:'2026-03-10',time:'11:15',person:'Personne fictive',place:'Atelier fictif',eventType:'Premier soin',
 circumstances:'Circonstances confidentielles',analysis:'',service:'',injurySite:'',injuryNature:'',daysOff:'0',workActivity:''};
try{
 const preview=await post(importer,{mode:'preview',rows:[row,{...row,row:90}]});
 assert.deepEqual((await preview.json()).preview.map(r=>r.state),['à importer','déjà présent']);
 assert.equal(sqlite.prepare('SELECT count(*) AS count FROM records').get().count,0);
 assert.equal((await post(importer,{mode:'import',rows:[{...row,date:'2025-03-10'}]})).status,400);
 assert.equal((await post(importer,{mode:'import',rows:[row]},'https://other.test')).status,403);
 user={role:'editor',id:'editor',displayName:'Éditeur'};
 assert.equal((await post(importer,{mode:'import',rows:[row]})).status,403);
 user={role:'admin',id:'admin',displayName:'Administrateur'};
 assert.equal((await (await post(importer,{mode:'import',rows:[row]})).json()).imported,1);
 assert.equal((await (await post(importer,{mode:'import',rows:[row]})).json()).imported,0);
 const incident=sqlite.prepare('SELECT * FROM records').get();
 assert.equal(incident.kind,'Accidents du travail');
 assert.equal(JSON.parse(incident.details).eventType,'Premier soin');
 assert.equal(JSON.parse(incident.details).sourceRow,'52');
 const before=await (await getPyramid()).json();
 assert.equal(before.periods.year.counts['first-aid'],1);
 const draft={recordId:incident.id,revision:1,mode:'create',title:'Vérifier la protection de la zone'};
 accessHealth=false;
 assert.equal((await post(ticketLink,draft)).status,403);
 assert.equal((await getPyramid()).status,403);
 accessHealth=true;accessTickets=false;
 assert.equal((await post(ticketLink,draft)).status,403);
 accessTickets=true;
 const created=await post(ticketLink,draft);
 assert.equal(created.status,200);
 const {ticketId,revision}=await created.json();
 assert.equal(revision,2);
 const ticket=JSON.parse(sqlite.prepare('SELECT data FROM hub_tickets WHERE id=?').get(ticketId).data);
 const label=sqlite.prepare("SELECT id,name,category FROM ticket_labels WHERE name_key='premier soin'").get();
 assert.equal(label.name,'Premier soin');
 assert.equal(label.category,'Sécurité');
 assert.deepEqual(ticket,{...hub.newTicket(),title:draft.title,teams:['qsse'],topicTags:[label.id]});
 assert.deepEqual(await (await getPyramid()).json(),before,'Un ticket lié ne compte pas une deuxième fois');
 assert.equal(JSON.parse(sqlite.prepare('SELECT details FROM records WHERE id=?').get(incident.id).details).linkedTicketId,ticketId);
 assert.equal((await post(ticketLink,{...draft,revision:2})).status,409);
 assert.equal(sqlite.prepare('SELECT COUNT(*) AS count FROM hub_tickets').get().count,1);
 assert.equal(sqlite.prepare('SELECT COUNT(*) AS count FROM record_history').get().count,1);
 assert.equal((await (await post(importer,{mode:'import',rows:[{...row,date:'2026-04-01'}]})).json()).imported,1);
 const second=sqlite.prepare("SELECT id FROM records WHERE json_extract(details,'$.date')='2026-04-01'").get();
 assert.equal((await post(ticketLink,{recordId:second.id,revision:1,mode:'link',ticketId})).status,200);
 assert.equal(JSON.parse(sqlite.prepare('SELECT details FROM records WHERE id=?').get(second.id).details).linkedTicketId,ticketId);
 assert.equal(sqlite.prepare('SELECT COUNT(*) AS count FROM hub_tickets').get().count,1);
 const thirdDate={...row,date:'2026-05-01'};
 assert.equal((await (await post(importer,{mode:'import',rows:[thirdDate]})).json()).imported,1);
 const third=sqlite.prepare("SELECT id FROM records WHERE json_extract(details,'$.date')='2026-05-01'").get();
 sqlite.prepare('UPDATE ticket_labels SET deleted_at=? WHERE id=?').run('2026-10-01T12:00:00Z',label.id);
 const otherTicket=await (await post(ticketLink,{...draft,recordId:third.id})).json();
 assert.equal(sqlite.prepare('SELECT deleted_at FROM ticket_labels WHERE id=?').get(label.id).deleted_at,null);
 assert.deepEqual(JSON.parse(sqlite.prepare('SELECT data FROM hub_tickets WHERE id=?').get(otherTicket.ticketId).data).topicTags,[label.id]);
 const change={recordId:second.id,revision:2,mode:'replace',ticketId:otherTicket.ticketId};
 accessTickets=false;
 assert.equal((await post(ticketLink,change)).status,403);
 accessTickets=true;
 assert.equal((await post(ticketLink,change)).status,200);
 assert.equal((await post(ticketLink,change)).status,409);
 assert.equal(JSON.parse(sqlite.prepare('SELECT details FROM records WHERE id=?').get(second.id).details).linkedTicketId,otherTicket.ticketId);
 const unlink={recordId:second.id,revision:3,mode:'unlink'};
 accessHealth=false;
 assert.equal((await post(ticketLink,unlink)).status,403);
 accessHealth=true;
 assert.deepEqual(await (await post(ticketLink,unlink)).json(),{ticketId:'',revision:4});
 assert.equal(JSON.parse(sqlite.prepare('SELECT details FROM records WHERE id=?').get(second.id).details).linkedTicketId,undefined);
 assert.equal(sqlite.prepare('SELECT COUNT(*) AS count FROM hub_tickets').get().count,2);

 const sample=sqlite.prepare('INSERT INTO records(id,kind,details,revision) VALUES (?,?,?,1)');
 for(const [id,date,eventType,kind='Accidents du travail'] of [
  ['ata','2026-03-14','Accident avec arrêt'],['atsa','2026-07-07','ATSA'],
  ['near','2026-05-17','Presque-accident'],['hazard','2026-10-12','Situation dangereuse'],
  ['hazards-register','2026-11-17','','Situations dangereuses'],['legacy-hazard','2025-12-31','','Incident'],
  ['late-previous','2025-11-17','ATA'],['early-previous','2025-11-16','Accident sans arrêt'],
  ['trip','2026-08-20','Accident de trajet'],['external','2026-08-21','Accident d’entreprise extérieure'],
  ['unknown','2026-09-17',''],['future','2026-11-18','Accident avec arrêt'],['invalid','2026-02-30','ATA'],
  ['irrelevant','2026-07-01','ATA','Audit'],
 ])sample.run(id,kind,JSON.stringify({date,eventType,person:'Personne non exposée au Dashboard'}));
 const near=await (await post(ticketLink,{...draft,recordId:'near'})).json();
 const nearData=JSON.parse(sqlite.prepare('SELECT data FROM hub_tickets WHERE id=?').get(near.ticketId).data);
 assert.equal(sqlite.prepare('SELECT name FROM ticket_labels WHERE id=?').get(nearData.topicTags[0]).name,'Presque-accident');

 const response=await getPyramid();
 assert.equal(response.status,200);
 assert.equal(response.headers.get('cache-control'),'private, no-store');
 const summary=await response.json();
 assert.doesNotMatch(JSON.stringify(summary),/Personne |confidentiel/);
 assert.deepEqual(summary.periods.year.counts,{ata:1,atsa:1,'first-aid':3,'near-miss':1,hazard:2});
 assert.equal(summary.periods.year.total,8);
 assert.equal(summary.periods.year.otherEvents,3);
 assert.deepEqual(summary.periods.previous.counts,{ata:1,atsa:1,'first-aid':0,'near-miss':0,hazard:1});
 assert.equal(summary.periods['12m'].from,'2025-11-17');
 assert.equal(summary.periods['12m'].total,10);
 assert.equal(summary.periods['6m'].from,'2026-05-17');
 assert.equal(summary.periods['6m'].total,4);
 assert.equal(bird.birdPeriodBounds('2026-08-31')['6m'].from,'2026-02-28');
 assert.equal(bird.birdPeriodBounds('2024-08-31')['6m'].from,'2024-02-29');
 accessHazards=false;
 const limited=await (await getPyramid()).json();
 assert.equal(limited.periods.year.counts.hazard,1);
 assert.equal(limited.includesHazardRegister,false);
 assert.deepEqual(limited.recent.events,[]);

 accessHazards=true;
 for(const [id,date,eventType,time,kind='Accidents du travail'] of [
  ['recent-trip','2026-11-17','ATJ','14:00'],['recent-aid','2026-11-17','1er soin','08:05'],
  ['unclassified','2026-11-16','','Détail médical confidentiel'],
  ['older-today','2026-11-17','ATSA','08:05'],
  ['recent-legacy','2026-11-10','','','Incident'],
  ['too-old','2026-11-09','ATA','12:00'],['inaccessible','2026-11-17','','15:00','Situations dangereuses'],
 ])sample.run(id,kind,JSON.stringify({date,eventType,time,person:'Personne confidentielle'}));
 sqlite.prepare('UPDATE records SET created=? WHERE id=?').run('2026-11-17T12:00:00Z','recent-aid');
 sqlite.prepare('UPDATE records SET created=? WHERE id=?').run('2026-11-17T10:00:00Z','older-today');
 const week=(await (await getPyramid()).json()).recent;
 assert.equal(week.from,'2026-11-10');
 assert.equal(week.to,'2026-11-17');
 assert.deepEqual(week.events,[
  {id:'recent-trip',date:'2026-11-17',time:'14:00',type:'Accident de trajet'},
  {id:'recent-aid',date:'2026-11-17',time:'08:05',type:'Premier soin',level:'first-aid'},
  {id:'older-today',date:'2026-11-17',time:'08:05',type:'Accident sans arrêt',level:'atsa'},
  {id:'hazards-register',date:'2026-11-17',time:'',type:'Situation dangereuse',level:'hazard'},
  {id:'unclassified',date:'2026-11-16',time:'',type:'Type à compléter'},
  {id:'recent-legacy',date:'2026-11-10',time:'',type:'Situation dangereuse',level:'hazard'},
 ]);
 assert.equal(bird.summarizeBirdEvents([],'2026-01-04',true).recent.from,'2025-12-28');

 const methods=[
  [{method:'5p',values:{},causes:[{id:'cause',parentId:null,answer:'',conclusion:'Fixation desserrée'}]},true],
  [{method:'5p',values:{},paths:[{id:'ancienne-piste',name:'Machine',values:{p1:'Guidage mal ajusté'}}]},true],
  [{method:'ishikawa',values:{materiel:'Butée usée'}},true],
  [{method:'8d',values:{d4:'Accessoire inadapté'}},true],
  [{method:'8d',values:{'root-equipment':'Oui'}},true],
  [{method:'8d',values:{containment:'Balisage posé',problem:'Chute',method:'Analyse prévue'}},false],
  [{method:'qqoqccp',values:{pourquoi:'Comprendre le contexte'}},false],
  [{method:'arbre-causes',values:{},causeTree:{outcome:'Chute',facts:[{id:'fact',text:'Sol encombré',kind:'variation'}],
   links:[{antecedentId:'fact',effectId:'final',uncertain:false}]}},true],
  [{method:'arbre-causes',values:{},causeTree:{outcome:'Chute',facts:[{id:'fact',text:'Hypothèse',kind:'variation'}],
   links:[{antecedentId:'fact',effectId:'final',uncertain:true}]}},false],
 ];
 const ticketData=sqlite.prepare('SELECT data FROM hub_tickets WHERE id=?');
 const saveTicket=sqlite.prepare('UPDATE hub_tickets SET data=?,revision=revision+1 WHERE id=?');
 for(const [analysis,documented] of methods){
  saveTicket.run(JSON.stringify({...nearData,analysis}),near.ticketId);
  const [followup]=await healthFollowup.healthTicketFollowups(db,user,[near.ticketId]);
  assert.equal(!!followup.analysis,documented,JSON.stringify(analysis));
 }

 const declaration={...workflows.blank,kind:'Accidents du travail',title:'Test de déclaration',status:'Signalé',owner:'Pilote test',
  details:{eventType:'Presque-accident',date:'2026-09-01',place:'Atelier test',circumstances:'Faits enregistrés',immediate:'Zone isolée'}};
 const {record:declared}=await (await post(recordsRoute,declaration)).json();
 assert.ok(declared.id);
 const closed={...declared,status:'Clôturé'};
 saveTicket.run(JSON.stringify({...nearData,analysis:methods[0][0]}),near.ticketId);
 const fault=await post(recordsRoute,{...closed,details:{...closed.details,linkedTicketId:near.ticketId}});
 assert.equal(fault.status,400,'Le client ne peut pas choisir un ticket différent pour la validation.');
 const {ticketId:followId,revision:followRevision}=await (await post(ticketLink,{...draft,recordId:declared.id})).json();
 const readyToClose={...closed,revision:followRevision};
 assert.equal((await post(recordsRoute,readyToClose)).status,400,'Créer un ticket vide ne suffit pas.');
 const followData=JSON.parse(ticketData.get(followId).data);
 const analysis={method:'5p',values:{p1:'Butée de protection desserrée'}};
 const action={id:'verifier',title:'Vérifier la butée',done:false,pilot:'',due:''};
 saveTicket.run(JSON.stringify({...followData,analysis,teams:['qsse','rh'],actions:[action]}),followId);
 const followRequest=()=>ticketLink.GET(new Request('https://example.test?recordId='+declared.id));
 user={role:'editor',id:'editor',displayName:'QSSE uniquement'};
 assert.equal((await (await followRequest()).json()).ticket,null);
 assert.equal((await post(recordsRoute,readyToClose)).status,400,'Le ticket RH non lisible ne peut pas servir à la clôture.');
 assert.ok(!(await (await recordsRoute.GET(new Request('https://example.test'))).json()).healthTickets.some(ticket=>ticket.id===followId));
 saveTicket.run(JSON.stringify({...followData,analysis,actions:[action]}),followId);
 const linkView=await followRequest();
 assert.equal(linkView.headers.get('cache-control'),'private, no-store');
 const followed=(await linkView.json()).ticket;
 assert.deepEqual(followed.analysis.causes,['Butée de protection desserrée']);
 assert.deepEqual(followed.actions,{done:0,total:1});
 accessHealth=false;
 assert.equal((await followRequest()).status,403);
 accessHealth=true;
 const official=await post(recordsRoute,{...readyToClose,details:{...readyToClose.details,eventType:'Accident avec arrêt'}});
 assert.equal(official.status,400);
 assert.match((await official.json()).error,/Référence de la déclaration externe/);
 beforeBatch=()=>saveTicket.run(JSON.stringify(followData),followId);
 assert.equal((await post(recordsRoute,readyToClose)).status,409,'Une analyse modifiée pendant la clôture impose une nouvelle vérification.');
 saveTicket.run(JSON.stringify({...followData,analysis,actions:[action]}),followId);
 const result=await post(recordsRoute,readyToClose);
 assert.equal(result.status,200);
 const resultRecord=(await result.json()).record;
 assert.equal(resultRecord.status,'Clôturé');
 assert.equal(resultRecord.details.analysis,undefined);
 assert.equal(resultRecord.details.linkedTicketId,followId);
 assert.equal((await post(ticketLink,{recordId:declared.id,revision:resultRecord.revision,mode:'unlink'})).status,409);
 const local=await post(recordsRoute,{...closed,id:undefined,details:{...closed.details,analysis:'Cause saisie dans le registre'}});
 assert.equal(local.status,200,'Une analyse directe permet de clôturer sans ticket.');
 console.log('Événements SSE : périodes, suivi du ticket, méthodes d’analyse, accès et clôture sans double saisie vérifiés.');
}finally{sqlite.close()}
