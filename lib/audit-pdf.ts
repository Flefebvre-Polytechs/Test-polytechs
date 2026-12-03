import PDFDocument from 'pdfkit';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {
  auditCriteria,auditGradeCounts,auditPrioritySections,auditQuestionType,auditScore,auditSections,
  type AuditPhoto,type Run,
} from '@/lib/hub';

export type AuditReport={
  title:string;description:string;date:string;teams:string[];author:string;
  revision:number;updatedAt:string;run:Run;url:string;
  photos:(AuditPhoto&{bytes:Buffer|null})[];
  tickets:{title:string;status:string;pilot:string;due:string;done:number;total:number}[];
};

const navy='#142F48',blue='#005FAA',ink='#192D42',muted='#52677C',line='#DDE6EE',pale='#F3F7FA';
const neutral={ink:muted,fill:'#EAF0F5',bar:'#CFDBE5'};
const green={ink:'#176548',fill:'#E5F4ED',bar:'#2B8A64'};
const ok={ink:'#285C3D',fill:'#ECF5E9',bar:'#7CB783'};
const amber={ink:'#824D08',fill:'#FFF1D8',bar:'#DEA548'};
const red={ink:'#9B2638',fill:'#FBE9ED',bar:'#BB3D52'};
const gradeTone:Record<string,typeof neutral>={
  'Très bien':green,'OK':ok,'Passable':amber,'NOK':red,
  'Conformes':green,'Non conformes':red,'Non applicables':neutral,
  'Conforme':green,'Non conforme':red,
};
type Column={label:string;width:number;center?:boolean};
type Cell={text:string;tone?:typeof neutral;progress?:number|null;destination?:string};

export function auditDate(value:string){
  if(!value)return 'Non renseignée';
  const date=new Date(value.length===10?value+'T12:00:00Z':value);
  return Number.isNaN(date.getTime())?'Non renseignée':new Intl.DateTimeFormat('fr-FR',{
    timeZone:'Europe/Paris',dateStyle:'long',...(value.length===10?{}:{timeStyle:'short'}),
  }).format(date);
}

export function auditDuration(run:Run){
  if(!run.startedAt||!run.completedAt)return 'Non mesurée';
  const seconds=Math.max(0,Math.floor((Date.parse(run.completedAt)-Date.parse(run.startedAt))/1000));
  return Number.isFinite(seconds)?(
    (Math.floor(seconds/3600)?Math.floor(seconds/3600)+' h ':'')+
    Math.floor(seconds%3600/60)+' min '+seconds%60+' s'
  ):'Non mesurée';
}

export async function buildAuditPdf(report:AuditReport):Promise<Buffer>{
  const {run}=report;
  const fourLevel=run.conformityScale==='four-level';
  const score=auditScore(run.answers);
  const sections=auditSections(run.answers);
  const priority=auditPrioritySections(sections,fourLevel?'NOK':'Non conforme');
  const priorityCount=priority.reduce((total,sector)=>total+sector.points.length,0);
  const priorityByTitle=new Map(priority.map(sector=>[sector.title,sector.points.length]));
  const priorityTitle=fourLevel?'NOK à traiter':'Non-conformités à traiter';
  const priorityDetail=fourLevel?'Détail des points NOK':'Détail des non-conformités';
  const sectorLabel=fourLevel?'secteur':'thème';
  const sectionDestinations=new Map(sections.map((section,index)=>[section.title,'secteur-'+index]));
  const photosByPoint=new Map<string,AuditReport['photos']>();
  const pointIds=new Set(run.answers.map(answer=>answer.id));
  const generalPhotos:AuditReport['photos']=[];
  for(const photo of report.photos){
    if(!photo.questionId||!pointIds.has(photo.questionId)){generalPhotos.push(photo);continue;}
    const points=photosByPoint.get(photo.questionId);
    if(points)points.push(photo);
    else photosByPoint.set(photo.questionId,[photo]);
  }

  const doc=new PDFDocument({
    autoFirstPage:false,bufferPages:true,size:'A4',margins:{top:40,bottom:15,left:40,right:40},
    info:{
      Title:report.title+' - Compte rendu d’audit',
      Author:run.completedBy||report.author,Subject:'Compte rendu Polytechs - révision '+report.revision,
    },
  });
  const chunks:Buffer[]=[];
  const finished=new Promise<Buffer>((resolve,reject)=>{
    doc.on('data',chunk=>chunks.push(chunk));
    doc.on('end',()=>resolve(Buffer.concat(chunks)));
    doc.on('error',reject);
  });
  doc.registerFont('regular',readFileSync(resolve(process.cwd(),'public/fonts/roboto-400.ttf')));
  doc.registerFont('bold',readFileSync(resolve(process.cwd(),'public/fonts/roboto-700.ttf')));
  const logo=readFileSync(resolve(process.cwd(),'public/polytechs-logo.png'));
  const left=40,width=515,bottom=780;
  let y=0;

  function write(text:string,x:number,top:number,size=10,color=ink,bold=false,centerWidth=0){
    doc.font(bold?'bold':'regular').fontSize(size).fillColor(color);
    const offset=centerWidth?(centerWidth-doc.widthOfString(text))/2:0;
    doc.text(text,x+offset,top,{lineBreak:false});
  }

  function wrap(text:string,maxWidth=width,size=10,bold=false){
    doc.font(bold?'bold':'regular').fontSize(size);
    const rows:string[]=[];
    for(const paragraph of text.split(/\r?\n/)){
      let current='';
      for(const word of paragraph.split(/\s+/)){
        if(!word)continue;
        const candidate=current?current+' '+word:word;
        if(doc.widthOfString(candidate)<=maxWidth){current=candidate;continue;}
        if(current){rows.push(current);current='';}
        for(const letter of word){
          if(current&&doc.widthOfString(current+letter)>maxWidth){rows.push(current);current='';}
          current+=letter;
        }
      }
      rows.push(current);
    }
    return rows;
  }

  function page(){
    doc.addPage();
    doc.rect(0,0,doc.page.width,5).fill(navy);
    doc.image(logo,left,24,{fit:[108,38]});
    write('COMPTE RENDU D’AUDIT',384,29,9,blue,true);
    write('Système de management intégré',384,45,8,muted);
    doc.moveTo(left,76).lineTo(left+width,76).strokeColor(line).lineWidth(0.7).stroke();
    y=94;
  }

  function ensure(height:number){if(y+height>bottom)page();}

  function para(text:string,{
    size=10,color=ink,bold=false,indent=0,gap=7,
  }:{size?:number;color?:string;bold?:boolean;indent?:number;gap?:number}={}){
    for(const row of wrap(text,width-indent,size,bold)){
      ensure(size*1.35);
      write(row,left+indent,y,size,color,bold);
      y+=size*1.35;
    }
    y+=gap;
  }

  function heading(text:string){
    ensure(45);
    y+=11;
    para(text,{size:15,color:navy,bold:true,gap:9});
  }

  function mark(name:string){doc.addNamedDestination(name,'XYZ',left,y-10,null);}

  function pill(text:string,x:number,top:number,w:number,tone:typeof neutral){
    doc.roundedRect(x,top,w,20,5).fill(tone.fill);
    write(text,x,top+4,9,tone.ink,true,w);
  }

  function table(title:string,columns:Column[],rows:Cell[][],destination?:string){
    if(!rows.length)return;
    const offsets=columns.map((_,index)=>columns.slice(0,index).reduce((sum,column)=>sum+column.width,left));
    const layouts=rows.map(row=>{
      const text=row.map((cell,index)=>wrap(cell.text.replace(/\s+/g,' '),columns[index].width-14,9,index===0||!!cell.destination));
      return {row,text,height:Math.max(28,...text.map(lines=>lines.length*12+12))};
    });
    function header(continued=false){
      if(!continued&&destination)mark(destination);
      heading(title+(continued?' (suite)':''));
      doc.roundedRect(left,y,width,25,5).fill(navy);
      columns.forEach((column,index)=>{
        write(column.label,offsets[index]+7,y+7,8,'#FFFFFF',true,column.center?column.width-14:0);
      });
      y+=25;
    }
    ensure(70+layouts[0].height);
    header();
    for(const [index,{row,text,height}] of layouts.entries()){
      if(y+height>bottom){page();header(true);}
      doc.rect(left,y,width,height).fill(index%2?pale:'#FFFFFF');
      doc.moveTo(left,y+height).lineTo(left+width,y+height).strokeColor(line).lineWidth(0.4).stroke();
      for(const [cellIndex,cell] of row.entries()){
        const {width:cellWidth,center}=columns[cellIndex],x=offsets[cellIndex];
        if(cell.tone){
          pill(cell.text,x+4,y+(height-20)/2,cellWidth-8,cell.tone);
        }else if(typeof cell.progress==='number'){
          doc.roundedRect(x+6,y+height/2-2,24,4,2).fill(neutral.fill);
          if(cell.progress>0)doc.roundedRect(x+6,y+height/2-2,24*cell.progress/100,4,1).fill(blue);
          write(cell.text,x+31,y+height/2-6,9,navy,true,cellWidth-35);
        }else{
          const cellTop=y+(height-text[cellIndex].length*12)/2;
          text[cellIndex].forEach((rowText,rowIndex)=>{
            write(rowText,x+7,cellTop+rowIndex*12,9,
              cell.destination?blue:ink,cellIndex===0||!!cell.destination,center?cellWidth-14:0);
          });
          if(cell.destination)doc.goTo(x,y,cellWidth,height,cell.destination);
        }
      }
      y+=height;
    }
    y+=10;
  }

  function photoRows(photos:AuditReport['photos']){
    const cellWidth=(width-12)/2;
    for(let i=0;i<photos.length;i+=2){
      const pair=photos.slice(i,i+2);
      const captions=pair.map(photo=>wrap((photo.caption||photo.name).replace(/\s+/g,' '),cellWidth-16,9));
      const height=211+Math.max(...captions.map(caption=>caption.length))*12;
      ensure(height+8);
      const top=y;
      for(const [index,photo] of pair.entries()){
        const x=left+index*(cellWidth+12);
        doc.roundedRect(x,top,cellWidth,height,6).fillAndStroke(pale,line);
        if(photo.bytes)doc.image(photo.bytes,x+8,top+8,{fit:[cellWidth-16,155],align:'center',valign:'center'});
        else write('Photo indisponible',x+14,top+65,10,muted);
        captions[index].forEach((row,rowIndex)=>write(row,x+8,top+172+rowIndex*12,9));
        const stampTop=top+177+captions[index].length*12;
        write(photo.author.slice(0,38),x+8,stampTop,8,muted);
        write(auditDate(photo.createdAt),x+8,stampTop+12,8,muted);
      }
      y=top+height+12;
    }
  }

  page();
  para(report.title,{size:26,color:navy,bold:true,gap:5});
  para(auditDate(report.date)+' · '+(run.completed?'Audit terminé':'Audit en cours')+' · Révision '+report.revision,{size:10,color:blue,bold:true,gap:5});
  para(report.teams.join(' · ')||'Service non renseigné',{color:muted,gap:17});

  const grades=fourLevel?auditGradeCounts(run.answers):[
    {label:'Conformes',count:score.conform},
    {label:'Non conformes',count:score.nonconform},
    {label:'Non applicables',count:score.na},
  ];
  const controlCount=score.total-score.information;
  const unevaluated=controlCount-score.applicable-score.na;
  const scoreWidth=153,gap=8,cardHeight=73;
  const cardWidth=(width-scoreWidth-grades.length*gap)/grades.length;
  ensure(cardHeight+46);
  doc.roundedRect(left,y,scoreWidth,cardHeight,8).fill(navy);
  write('TAUX DE CONFORMITÉ',left+12,y+10,8,'#D6E6F3',true);
  write(score.percent===null?'N/A':score.percent+' %',left+12,y+22,27,'#FFFFFF',true);
  write(score.applicable+' / '+controlCount+' points évalués',left+12,y+55,8,'#D6E6F3');
  for(const [index,{label,count}] of grades.entries()){
    const x=left+scoreWidth+gap+index*(cardWidth+gap),tone=gradeTone[label]||neutral;
    doc.roundedRect(x,y,cardWidth,cardHeight,8).fill(tone.fill);
    write(label,x+10,y+11,9,tone.ink,true);
    write(String(count),x+10,y+29,24,tone.ink,true);
  }
  y+=cardHeight+11;
  doc.roundedRect(left,y,width,6,3).fill(neutral.fill);
  let barX=left;
  for(const {label,count} of grades){
    if(!count||!controlCount)continue;
    const length=width*count/controlCount;
    doc.rect(barX,y,length,6).fill((gradeTone[label]||neutral).bar);
    barX+=length;
  }
  y+=13;
  const coverage=fourLevel?unevaluated+(unevaluated===1?' point non évalué':' points non évalués'):
    score.requiredPending+(score.requiredPending===1?' réponse obligatoire à compléter':' réponses obligatoires à compléter');
  para(coverage,{size:9,color:muted,bold:true,gap:4});
  para(fourLevel?'Taux calculé sur les points évalués. Les réponses Très bien et OK sont conformes.':
    'Le taux porte sur les contrôles évalués applicables. Les N/A et les champs de contexte sont exclus.',{size:8,color:muted,gap:11});

  if(priorityCount){
    const highlighted=priority.slice(0,3).map(section=>({
      count:section.points.length,lines:wrap(section.title.replace(/\s+/g,' '),width-105,9,true),
    }));
    const panelHeight=54+highlighted.reduce((sum,row)=>sum+Math.max(25,row.lines.length*12+8),0)+11;
    ensure(panelHeight+10);
    const top=y;
    doc.roundedRect(left,top,width,panelHeight,8).fillAndStroke('#FFF6F7','#ECD2D8');
    doc.roundedRect(left,top+9,3,panelHeight-18,1).fill(red.bar);
    write(priorityTitle,left+13,top+10,14,red.ink,true);
    write(
      priorityCount+' point'+(priorityCount===1?'':'s')+' · '+priority.length+' '+sectorLabel+(priority.length===1?'':'s'),
      left+13,top+31,9,red.ink,
    );
    const link='Voir le détail';
    const linkX=left+width-103;
    pill(link,linkX,top+13,90,red);
    doc.goTo(linkX,top+13,90,20,'priorites');
    y=top+52;
    for(const {count,lines} of highlighted){
      const height=Math.max(25,lines.length*12+8);
      doc.moveTo(left+13,y).lineTo(left+width-13,y).strokeColor('#ECD2D8').lineWidth(0.5).stroke();
      lines.forEach((row,index)=>write(row,left+13,y+6+index*12,9,ink,true));
      pill(count+(fourLevel?' NOK':count===1?' écart':' écarts'),left+width-81,y+(height-20)/2,68,red);
      y+=height;
    }
    y=top+panelHeight+8;
  }else if(score.applicable){
    para(fourLevel?'Aucun NOK parmi les points évalués.':'Aucune non-conformité parmi les points évalués.',{size:10,color:green.ink,bold:true});
  }
  if(run.notes?.trim()){
    heading('Synthèse et autres observations');
    para(run.notes);
  }

  const fourLevelColumns:Column[]=[
    {label:'Secteur',width:186},{label:'Conformité',width:74,center:true},
    {label:'Évalués',width:50,center:true},{label:'Très bien',width:46,center:true},
    {label:'OK',width:31,center:true},{label:'Passable',width:48,center:true},
    {label:'NOK',width:33,center:true},{label:'À évaluer',width:47,center:true},
  ];

  function scoreCells(summary:ReturnType<typeof auditScore>):Cell[]{
    const count=summary.total-summary.information;
    return [
      {text:summary.percent===null?'—':summary.percent+' %',progress:summary.percent},
      {text:summary.applicable+'/'+count},
    ];
  }
  function gradeCells(summary:ReturnType<typeof auditScore>,counts:ReturnType<typeof auditGradeCounts>):Cell[]{
    return [
      ...counts.map(({label,count})=>({
        text:String(count),
        ...((label==='NOK'||label==='Passable')&&count?{tone:gradeTone[label]}:{}),
      })),
      {text:String(summary.total-summary.information-summary.applicable-summary.na)},
    ];
  }

  if(fourLevel){
    const rankedSections=sections.map(section=>({...section,grades:auditGradeCounts(section.answers)}))
      .sort((a,b)=>(priorityByTitle.get(b.title)||0)-(priorityByTitle.get(a.title)||0)
        ||b.grades[2].count-a.grades[2].count);
    table('Synthèse par secteur',fourLevelColumns,rankedSections.map(section=>[
      {text:section.title,destination:sectionDestinations.get(section.title)},
      ...scoreCells(section.score),...gradeCells(section.score,section.grades),
    ]));
    const criteria=auditCriteria(run.answers).filter(criterion=>criterion.score.applicable)
      .sort((a,b)=>b.grades[3].count-a.grades[3].count||b.grades[2].count-a.grades[2].count);
    table('Résultats par critère',[{label:'Critère',width:186},...fourLevelColumns.slice(1)],criteria.map(criterion=>[
      {text:criterion.title},...scoreCells(criterion.score),...gradeCells(criterion.score,criterion.grades),
    ]));
  }else{
    table('Synthèse par thème',[
      {label:'Thème',width:231},{label:'Conformité',width:76,center:true},{label:'Évalués',width:51,center:true},
      {label:'Non conf.',width:58,center:true},{label:'N/A',width:50,center:true},{label:'À compléter',width:49,center:true},
    ],sections.map(section=>[
      {text:section.title,destination:sectionDestinations.get(section.title)},
      ...scoreCells(section.score),
      {text:String(section.score.nonconform),tone:section.score.nonconform?red:undefined},
      {text:String(section.score.na)},{text:String(section.score.pending)},
    ]));
  }
  if(priorityCount){
    table(priorityDetail,[
      {label:fourLevel?'Secteur':'Thème',width:151},{label:'Point de contrôle',width:150},{label:'Observation',width:214},
    ],priority.flatMap(section=>section.points.map(point=>{
      const comment=point.comment.trim().replace(/\s+/g,' ');
      const preview=comment.length>220?comment.slice(0,220).replace(/\s+\S*$/,'')+'…':comment;
      const photoCount=photosByPoint.get(point.id)?.length||0;
      const observation=[preview,photoCount?photoCount+' photo'+(photoCount===1?'':'s'):''].filter(Boolean).join(' · ');
      return [{text:section.title},{text:point.label,destination:'point-'+point.id},{text:observation||'—'}];
    })),'priorites');
  }

  const facts=[
    ['Occurrence prévue',auditDate(report.date)],['Réalisé par',run.completedBy||run.startedBy||report.author],
    ['Lieu / atelier',run.location||'Non renseigné'],['Personnes auditées',run.auditee||'Non renseignées'],
    ['Début enregistré',auditDate(run.startedAt||'')],['Fin enregistrée',auditDate(run.completedAt||'')],
    ['Durée écoulée',auditDuration(run)],['Dernière modification',auditDate(report.updatedAt)+' · '+report.author],
  ];
  const factRows=facts.map(([label,value])=>({label,rows:wrap(value,340,9)}));
  ensure(45+factRows.reduce((height,fact)=>height+fact.rows.length*13+6,0));
  heading('Informations de l’audit');
  for(const {label,rows} of factRows){
    ensure(rows.length*13+6);
    write(label,left,y,9,muted);
    for(const row of rows){write(row,left+170,y,9);y+=13;}
    y+=6;
  }
  if(report.description){heading('Consignes et périmètre');para(report.description);}

  ensure(158);
  heading('Détail des contrôles');
  let number=0;
  for(const section of sections){
    const sectionTitle=section.title.replace(/\s+/g,' ');
    ensure(100+wrap(sectionTitle,width,14,true).length*19);
    mark(sectionDestinations.get(section.title)!);
    para(sectionTitle,{size:14,color:navy,bold:true,gap:5});
    const sectionGrades=fourLevel?auditGradeCounts(section.answers).map(grade=>grade.count+' '+grade.label).join(' · '):
      section.score.conform+' conforme(s) · '+section.score.nonconform+' non conforme(s) · '+section.score.na+' N/A';
    para(sectionGrades+' · '+section.score.pending+' non renseigné(s)',{size:9,color:muted,gap:8});
    for(const answer of section.answers){
      number++;
      const conformity=auditQuestionType(answer)==='conformity';
      const result=fourLevel&&answer.result==='À faire'?'Non évalué':answer.result;
      const tone=gradeTone[result]||neutral;
      const label=number+'. '+answer.label.replace(/\s+/g,' ');
      const labelRows=wrap(label,conformity?width-128:width-24,10,true);
      const height=Math.max(32,labelRows.length*13+15);
      ensure(height+25);
      mark('point-'+answer.id);
      const highlight=result==='NOK'||result==='Non conforme';
      doc.roundedRect(left,y,width,height,5).fill(highlight?red.fill:pale);
      if(highlight)doc.roundedRect(left,y+3,3,height-6,1).fill(red.bar);
      labelRows.forEach((row,index)=>write(row,left+10,y+8+index*13,10,ink,true));
      if(conformity)pill(result,left+width-111,y+(height-20)/2,101,tone);
      y+=height+7;
      if(!conformity)para(answer.value||'Non renseigné',{size:10,bold:true,indent:10,gap:5});
      if(answer.help)para('Critère : '+answer.help,{size:8,color:muted,indent:10,gap:5});
      if(answer.comment){
        para(answer.comment,{size:10,indent:10,gap:4});
        if(answer.author||answer.updatedAt)para([answer.author,answer.updatedAt?auditDate(answer.updatedAt):''].filter(Boolean).join(' · '),
          {size:8,color:muted,indent:10,gap:7});
      }
      photoRows(photosByPoint.get(answer.id)||[]);
      y+=5;
    }
    y+=8;
  }

  if(generalPhotos.length){heading('Photos générales');photoRows(generalPhotos);}
  if(report.tickets.length){
    heading('Tickets et actions associés');
    para('État des tickets au moment de la génération du rapport.',{size:8,color:muted});
    for(const ticket of report.tickets){
      ensure(50);
      para(ticket.title,{bold:true,gap:4});
      para(ticket.status+' · '+(ticket.pilot||'Pilote à désigner')+' · Échéance : '+(ticket.due?auditDate(ticket.due):'non fixée')+
        ' · '+ticket.done+'/'+ticket.total+' action(s) réalisée(s)',{size:9,color:muted,gap:12});
    }
  }
  heading('Traçabilité');
  para('Document généré à partir du compte rendu enregistré. Les droits du site s’appliquent à la consultation. Diffusion interne aux personnes habilitées.',{size:8,color:muted});
  ensure(20);
  const linkText='Ouvrir le compte rendu dans Polytechs';
  write(linkText,left,y,9,blue);
  doc.link(left,y,doc.widthOfString(linkText),14,report.url);

  const pages=doc.bufferedPageRange();
  for(let i=0;i<pages.count;i++){
    doc.switchToPage(i);
    doc.moveTo(left,803).lineTo(left+width,803).strokeColor(line).lineWidth(0.5).stroke();
    write('Polytechs · Diffusion interne · Révision '+report.revision,left,814,8,muted);
    write((i+1)+' / '+pages.count,502,814,8,muted,false,53);
  }
  doc.end();
  return finished;
}
