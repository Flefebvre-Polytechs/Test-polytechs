import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import ts from 'typescript';
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'qse-board-'));
try{const p=path.join(dir,'board.mjs');fs.writeFileSync(p,ts.transpileModule(fs.readFileSync('lib/unit-dashboard.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText);const {numericTarget,targetReached,indicatorMeasurements,periodMeasurements,recordMeasurement,validMeasurement,defaultBoard,boardError,actionSummary,newWidget,duplicateWidget,reorderWidgets,safeLink,readableInk,safeEmbedUrl,normalizeEmbedUrl}=await import(p);const b=defaultBoard();assert.equal(boardError(b),'');assert.ok(boardError({...b,widgets:[b.widgets[0],b.widgets[0]]}));assert.ok(boardError({...b,widgets:[{...b.widgets[0],type:'unknown'}]}));assert.ok(boardError({...b,widgets:[{...b.widgets[0],date:'2026-02-30'}]}));assert.deepEqual(actionSummary([{status:'À faire',due:'2026-09-24',programYear:2026},{status:'En cours',due:'2026-09-25',programYear:2026},{status:'Clôturée',due:'2026-01-01',programYear:2026},{status:'À vérifier',due:'',programYear:2027}],'2026-09-25',2026),{open:3,late:1,undated:1,verify:1,total:3,closed:1});const old={title:'Ancien tableau',widgets:b.widgets.map(({items,rows,...w})=>w)};assert.equal(boardError(old),'');const custom={title:'Libre',columns:4,gap:24,background:'#123456',widgets:[{...newWidget('chart'),span:3,minHeight:240,accent:'#ff8800',rows:[['Écart','-2,5'],['Objectif','8']]}]};assert.equal(boardError(custom),'');assert.equal(boardError({...custom,widgets:[{...custom.widgets[0],chartType:'donut'}]}),'');assert.ok(boardError({...custom,widgets:[{...custom.widgets[0],chartType:'script'}]}));assert.ok(boardError({...custom,columns:7}));assert.equal(boardError({...custom,columns:6,widgets:[{...custom.widgets[0],span:6}]}),'');assert.ok(boardError({...custom,widgets:[{...custom.widgets[0],span:7}]}));assert.ok(boardError({...custom,widgets:[{...custom.widgets[0],rows:[['Invalide','NaN']]}]}));assert.ok(boardError({...custom,widgets:[{...custom.widgets[0],background:'url(https://example.com)'}]}));assert.equal(safeLink('javascript:alert(1)'),false);assert.equal(safeLink('https://user:pass@example.com'),false);assert.equal(safeLink('https://example.com/document.pdf'),true);assert.equal(readableInk('#000000'),'#ffffff');const copy=duplicateWidget(custom.widgets[0]);assert.notEqual(copy.id,custom.widgets[0].id);copy.rows[0][0]='Modifié';assert.equal(custom.widgets[0].rows[0][0],'Écart');assert.deepEqual(reorderWidgets(b.widgets,b.widgets[0].id,b.widgets[2].id).slice(0,3).map(w=>w.id),[b.widgets[1].id,b.widgets[2].id,b.widgets[0].id]);const sharepoint='https://stepolymerestechniques.sharepoint.com/sites/EquipeQSSE/_layouts/15/Doc.aspx?sourcedoc={1fed3a71-225f-44d9-96b2-e6f608f915d9}&action=embedview&Item=Graphique%201';assert.equal(normalizeEmbedUrl(sharepoint+'"></iframe>'),sharepoint);assert.equal(normalizeEmbedUrl('<iframe src="'+sharepoint.replaceAll('&','&amp;')+'" width="500"></iframe>'),sharepoint);assert.equal(normalizeEmbedUrl("<iframe src='"+sharepoint+"'></iframe>"),sharepoint);assert.equal(safeEmbedUrl(sharepoint+'"></iframe>'),false);assert.equal(safeEmbedUrl(normalizeEmbedUrl(sharepoint+'"></iframe>')),true);assert.equal(safeEmbedUrl(normalizeEmbedUrl('<iframe src="javascript:alert(1)"></iframe>')),false);assert.equal(normalizeEmbedUrl('<iframe data-src="https://app.powerbi.com"></iframe>'),'');const embedded={...newWidget('embed'),embedUrl:'https://app.powerbi.com/view?r=test'};assert.equal(boardError({title:'Intégration',widgets:[embedded]}),'');assert.equal(boardError({title:'Intégration',widgets:JSON.parse(JSON.stringify([embedded]))}),'');assert.equal(safeEmbedUrl('https://polytechs.sharepoint.com/sites/QSSE'),true);assert.equal(safeEmbedUrl('https://www.youtube-nocookie.com/embed/test'),true);for(const url of ['javascript:alert(1)','data:text/html,test','http://app.powerbi.com/view','https://user:pass@app.powerbi.com/view','https://app.powerbi.com.evil.test','https://evilsharepoint.com','https://sharepoint.com','https://app.powerbi.com:8443/view','https://127.0.0.1','<iframe src="https://app.powerbi.com"></iframe>']){assert.equal(safeEmbedUrl(url),false,url);assert.ok(boardError({title:'Intégration',widgets:[{...embedded,embedUrl:url}]}),url)}assert.ok(boardError({title:'Intégration',widgets:[newWidget('embed')]}));const embedCopy=duplicateWidget(embedded);assert.equal(embedCopy.embedUrl,embedded.embedUrl);assert.notEqual(embedCopy.id,embedded.id);console.log('Intégrations : sauvegarde JSON, compatibilité, duplication et rejet des liens non autorisés vérifiés.');console.log('Personnalisation, compatibilité, duplication, liens et déplacement vérifiés.');const meter={...newWidget('indicator'),value:'10',date:'2026-01-31'};recordMeasurement(meter,{date:'2026-10-14',value:'20',text:'Jour'});recordMeasurement(meter,{date:'2026-10-14',value:'21',text:'Correction'});assert.equal(meter.measurements.length,2);assert.equal(meter.value,'21');recordMeasurement(meter,{date:'2026-09-01',value:'12',text:''});assert.equal(meter.date,'2026-10-14');assert.equal(periodMeasurements(meter,1,'2026-10-14').length,1);assert.equal(periodMeasurements(meter,3,'2026-10-14').length,2);assert.equal(periodMeasurements(meter,12,'2026-10-14').length,3);assert.equal(validMeasurement({date:'2026-02-30',value:'4',text:''}),false);assert.equal(validMeasurement({date:'2026-02-01',value:'',text:''}),false);assert.equal(boardError({title:'Suivi',widgets:[meter]}),'');assert.equal(periodMeasurements({...meter,measurements:[],date:'2026-02-28',value:'5'},1,'2026-03-31').length,1);assert.equal(numericTarget(''),undefined);assert.equal(numericTarget('0'),0);assert.equal(numericTarget('2,5'),2.5);assert.equal(numericTarget('abc'),undefined);assert.equal(targetReached(10,10,'at-least'),true);assert.equal(targetReached(9,10,'at-least'),false);assert.equal(targetReached(0,0,'at-most'),true);assert.equal(targetReached(1,0,'at-most'),false);assert.ok(boardError({title:'Test',widgets:[{...meter,targetDirection:'invalid'}]}));console.log('Objectifs : minimum, maximum, égalité, zéro et valeurs invalides vérifiés.');console.log('Historique, correction, conservation et périodes vérifiés.');console.log('Configuration, dates limites et périmètre annuel vérifiés.')

const {dashboardIndicatorSeries,indicatorDaysSince,indicatorPeriodStart,validIndicatorMeasurement}=await import(p);
const setting=(frequency='day')=>({format:'series',frequency,category:'Production',description:''});
const source=(id,rows)=>{
 const w={...newWidget('indicator',id),title:id,unit:'kg',indicator:setting()};
 for(const [date,value] of rows)recordMeasurement(w,{date,value:String(value),text:''});
 return w;
};
const first=source('source-a',[['2026-10-31',12],['2026-11-02',8],['2026-11-04',0]]);
const second=source('source-b',[['2026-10-31',15],['2026-11-04',5]]);
const computed=(id,model,operation,sources,extra={},frequency='day')=>({
 ...newWidget('indicator',id),title:id,unit:operation==='count'?'mesures':'kg',
 indicator:{...setting(frequency),calculation:{model,operation,sources,...extra}},
});
const sum=computed('total','combine','sum',[first.id,second.id]);
const count=computed('decompte','combine','count',[first.id,second.id]);
const monthly=computed('mensuel','resample','sum',[first.id],{},'month');
const calendar=computed('cumul','calendar','sum',[first.id],{window:'month'});
const rolling=computed('moyenne','rolling','average',[first.id],{days:3});
const chain=computed('maximum','calendar','max',[monthly.id],{window:'year'},'month');
const widgets=[first,second,sum,count,monthly,calendar,rolling,chain];
assert.equal(boardError({title:'Indicateurs',widgets}),'');
const results=dashboardIndicatorSeries(widgets);
const rows=id=>results.get(id).map(row=>[row.date,Number(row.value)]);
assert.deepEqual(rows(sum.id),[['2026-10-31',27],['2026-11-04',5]],'Missing source periods do not create partial sums');
assert.deepEqual(rows(count.id),[['2026-10-31',2],['2026-11-02',1],['2026-11-04',2]]);
assert.deepEqual(rows(monthly.id),[['2026-10-01',12],['2026-11-01',8]]);
assert.deepEqual(rows(calendar.id),[['2026-10-31',12],['2026-11-02',8],['2026-11-04',8]]);
assert.deepEqual(rows(rolling.id),[['2026-10-31',12],['2026-11-02',10],['2026-11-04',4]]);
assert.deepEqual(rows(chain.id),[['2026-10-01',12],['2026-11-01',12]]);
assert.match(boardError({title:'Indicateurs',widgets:[second,sum]}),/sources/);
assert.match(boardError({title:'Indicateurs',widgets:[first,{...second,unit:'t'},sum]}),/unité/);
assert.match(boardError({title:'Indicateurs',widgets:[first,second,{...sum,value:'99',date:'2026-11-03'}]}),/valeurs automatiques/);
const cycle=computed('cycle','calendar','sum',['cycle'],{window:'year'});
assert.match(boardError({title:'Indicateurs',widgets:[cycle]}),/dépendre de lui-même/);
const weekly={...newWidget('indicator','week'),indicator:setting('week')};
recordMeasurement(weekly,{date:'2026-12-01',value:'3,5',text:''});
recordMeasurement(weekly,{date:'2026-12-06',value:'6',text:'Correction'});
assert.deepEqual(weekly.measurements,[{date:'2026-11-30',value:'6',text:'Correction'}]);
assert.equal(indicatorPeriodStart('2026-12-03','quarter'),'2026-10-01');
assert.equal(indicatorDaysSince('2026-10-24','2026-10-26'),2,'Day counts ignore daylight-saving transitions');
const status={...newWidget('indicator','status'),indicator:{...setting('month'),format:'status',statuses:'two'}};
assert.ok(validIndicatorMeasurement(status,{date:'2026-10-24',value:'1',text:''}));
assert.ok(!validIndicatorMeasurement(status,{date:'2026-10-24',value:'2',text:''}));
assert.ok(!validIndicatorMeasurement(sum,{date:'2026-10-24',value:'1',text:''}));
console.log('Indicateurs guidés : périodes, calculs, sources, statuts et historique vérifiés.');
}finally{fs.rmSync(dir,{recursive:true,force:true})}
