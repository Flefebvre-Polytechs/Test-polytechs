import {database} from '@/db/raw';
import {requireRole} from '@/lib/access';
import {recordAccess} from '@/lib/record-access';
import {healthEventKind} from '@/lib/health-events';
import {birdPeriodBounds,summarizeBirdEvents} from '@/lib/bird-pyramid';
import {parisToday} from '@/lib/unit-dashboard';

const respond=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});

export async function GET(request:Request){
 try {
  const gate=await requireRole(request);
  if(gate.error)return gate.error;
  const canRead=await recordAccess(gate.user!,[]);
  if(!canRead({kind:healthEventKind}))return respond({error:'Accès au registre des événements nécessaire.'},403);
  const includesHazardRegister=canRead({kind:'Situations dangereuses'});
  const kinds=includesHazardRegister?[healthEventKind,'Situations dangereuses','Incident']:[healthEventKind];
  const today=parisToday(),{previous}=birdPeriodBounds(today);
  // The dashboard receives only counts. Personal details stay in the register.
  const {results}=await database().prepare(`SELECT kind,details->>'$.eventType' AS eventType,details->>'$.date' AS date
   FROM records WHERE kind IN (SELECT value FROM json_each(?))
   AND CASE WHEN json_valid(details) THEN details->>'$.date' BETWEEN ? AND ? ELSE 0 END`)
   .bind(JSON.stringify(kinds),previous.from,today).all<{kind:string;date:string|null;eventType:string|null}>();
  return respond(summarizeBirdEvents(results,today,includesHazardRegister));
 }catch(error){
  console.error('Pyramide de Bird',error);
  return respond({error:'La pyramide de Bird est temporairement indisponible.'},503);
 }
}
