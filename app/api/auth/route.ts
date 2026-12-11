import {epiCanRead} from '@/lib/epi-access';
import {currentEpiAccount,currentEpiUser,rememberEpiDevice,endEpiSession,clearEpiCookie} from '@/lib/epi-session';
import {after} from 'next/server';
import {startChallenge,consumeChallenge,digest} from '@/lib/email-auth';
import {emailMfaRequired,mailConfigured,validEmail} from '@/lib/security-mail';
import {database} from '@/db/raw';
import {account,needsRehash,linkSiteIdentity,throttle,clearThrottle,securityEvent,checkOrigin,checkPassword,clearCookie,currentUser,emailMfaExempt,endSession,hashPassword,issueSession,sessionMaterial,touchSession,userByName,type DbUser} from '@/lib/access';

const fail=(error:string,status=400)=>Response.json({error},{status,headers:{'Cache-Control':'private, no-store'}});
const invalidCredentials=()=>fail('Adresse e-mail ou mot de passe incorrect.',401);
export async function GET(req:Request){try{return Response.json({account:await (new URL(req.url).searchParams.get('scope')==='epi-scan'?currentEpiUser(req):currentUser(req))},{headers:{'Cache-Control':'private, no-store'}})}catch(e){console.error(e);return fail('Service de connexion indisponible.',503)}}
export async function POST(req:Request){try{if(!checkOrigin(req))return fail('Requête non autorisée.',403);const reader=req.body?.getReader();if(!reader)return fail('Demande invalide.');const chunks:Uint8Array[]=[];let size=0;for(;;){const item=await reader.read();if(item.done)break;size+=item.value.byteLength;if(size>4096){await reader.cancel();return fail('Demande trop volumineuse.',413)}chunks.push(item.value)}const raw=Buffer.concat(chunks).toString('utf8');let body:Record<string,unknown>;try{body=JSON.parse(raw)}catch{return fail('Demande invalide.');}if(!body||typeof body!=='object')return fail('Demande invalide.');const action=body.action;
if(action==='activity'){const valid=await touchSession(req);return valid?Response.json({ok:true},{headers:{'Cache-Control':'private, no-store'}}):fail('Votre session a expiré après 15 minutes d’inactivité. Reconnectez-vous.',401)}
if(action==='remember-epi'){
 const user=await currentEpiUser(req);
 const cookie=user?await rememberEpiDevice(req,user):null;
 if(!cookie)return fail('Connexion EPI nécessaire.',401);
 return Response.json({ok:true},{headers:{'Cache-Control':'private, no-store','Set-Cookie':cookie}});
}
if(action==='verify-email')return consumeChallenge(body.challenge,'login',body.code);
if(action==='reset-password')return consumeChallenge(body.token,'reset','',body.newPassword);
if(action==='forgot-password'){
 if(!mailConfigured())return fail('La récupération par e-mail doit être configurée par votre administrateur.',503);
 const identifier=typeof body.identifier==='string'?body.identifier.trim().toLowerCase():'';
 if(identifier.length>254||!identifier)return fail('Renseignez votre adresse e-mail.');
 const message={ok:true,message:'Si un compte correspond et dispose d’une adresse e-mail, un lien de réinitialisation vous sera envoyé.'};
 if(await throttle('reset-request:'+digest(identifier),3,60*60000))return Response.json(message,{headers:{'Cache-Control':'private, no-store'}});
 // Never use an untrusted Host header to construct a recovery URL.
 const matches=validEmail(identifier)?(await database().prepare('SELECT * FROM users WHERE lower(trim(email))=? LIMIT 2').bind(identifier).all<DbUser>()).results:[];
 const row=matches.length===1?matches[0]:null;
 if(row?.email&&!row.disabled_at&&validEmail(row.email)&&!await throttle('reset-user:'+row.id,3,60*60000))after(async()=>{
  try{if(await startChallenge(row,'reset'))await securityEvent('password_reset_requested',row.id)}catch{await securityEvent('security_mail_failed',row.id,'reset')}
 });
 return Response.json(message,{headers:{'Cache-Control':'private, no-store'}});
}

if(action==='login'){
 const username=String(body.email||body.username||'').trim().toLowerCase(),password=String(body.password||'');
 const emailLogin=validEmail(username);
 if((!emailLogin&&!/^[a-z0-9._-]{3,40}$/.test(username))||password.length>256)return invalidCredentials();
 const db=database();
 if(await throttle('login:'+username))return fail('Trop de tentatives. Réessayez dans 15 minutes.',429);
 const matches=emailLogin?(await db.prepare('SELECT * FROM users WHERE lower(trim(email))=? LIMIT 2').bind(username).all<DbUser>()).results:[];
 const legacy=emailLogin?null:await userByName(username);
 const user=emailLogin?(matches.length===1?matches[0]:null):legacy&&!legacy.email?legacy:null;
 if(!user||user.disabled_at||!await checkPassword(password,user.password_hash)){
  await securityEvent('login_failed','',username);
  return invalidCredentials();
 }
 await clearThrottle('login:'+username);
 if(needsRehash(user.password_hash)){
  await db.prepare('UPDATE users SET password_hash=? WHERE id=? AND password_hash=? AND disabled_at IS NULL')
   .bind(await hashPassword(password),user.id,user.password_hash).run();
 }
 if(body.scope==='epi-scan'){
  const scoped=account(user);if(!await epiCanRead(scoped))return fail('Accès EPI non autorisé.',403);
  const cookie=await rememberEpiDevice(req,scoped);
  if(!cookie)return invalidCredentials();
  await securityEvent('login_epi',user.id);
  return Response.json({account:scoped},{headers:{'Cache-Control':'private, no-store','Set-Cookie':cookie}});
 }
 const mfaExempt=emailMfaExempt(user.email);
 if(emailMfaRequired()&&!mfaExempt){
  if(!user.email||!validEmail(user.email))return fail('Aucune adresse e-mail n’est associée à votre compte. Contactez un administrateur.',403);
  if(!mailConfigured())return fail('La vérification par e-mail est temporairement indisponible. Contactez un administrateur.',503);
  if(await throttle('mfa-send:'+user.id,3,10*60000))return fail('Trop de codes demandés. Réessayez dans 10 minutes.',429);
  // Refresh the hash snapshot after a legacy-password upgrade.
  const refreshed=await userByName(user.username);
  const challenge=refreshed?await startChallenge(refreshed,'login'):null;
  if(!challenge)return invalidCredentials();
  await securityEvent('login_code_requested',user.id);
  return Response.json({requiresEmailCode:true,...challenge},{headers:{'Cache-Control':'private, no-store'}});
 }
 const cookie=await issueSession(user.id,mfaExempt?'email-mfa-exempt':'password');
 if(!cookie)return invalidCredentials();
 if(!mfaExempt)await linkSiteIdentity(req,user.id);
 await securityEvent(mfaExempt?'login_mfa_exempt':'login',user.id);
 return Response.json({account:account(user)},{headers:{'Cache-Control':'private, no-store','Set-Cookie':cookie}});
}
if(action==='logout'){await endSession(req);await endEpiSession(req);const response=Response.json({ok:true});response.headers.set('Cache-Control','private, no-store');response.headers.set('Set-Cookie',clearCookie);response.headers.append('Set-Cookie',clearEpiCookie);return response}
if(action==='password'){const epiOnly=body.scope==='epi-scan';const user=await (epiOnly?currentEpiAccount(req):currentUser(req));if(!user)return fail('Connexion nécessaire.',401);if(epiOnly&&!await epiCanRead(user))return fail('Accès EPI non autorisé.',403);const oldPassword=String(body.oldPassword||''),newPassword=String(body.newPassword||'');if(newPassword.length<12||newPassword.length>256||(newPassword.toLowerCase()===user.username||newPassword.toLowerCase()===user.email?.toLowerCase()))return fail('Choisissez un mot de passe de 12 caractères minimum, différent de votre adresse e-mail.');const row=await userByName(user.username);if(await throttle('password:'+user.id))return fail('Trop de tentatives. Réessayez dans 15 minutes.',429);if(!row||!await checkPassword(oldPassword,row.password_hash))return fail('Mot de passe actuel incorrect.',401);const db=database(),nextHash=await hashPassword(newPassword),session=await sessionMaterial();
const updated="EXISTS (SELECT 1 FROM users WHERE id=? AND password_hash=? AND disabled_at IS NULL)";
const mfaExempt=emailMfaExempt(user.email);
const result=await db.batch([
 db.prepare('UPDATE users SET password_hash=?,must_change_password=0 WHERE id=? AND password_hash=? AND disabled_at IS NULL').bind(nextHash,user.id,row.password_hash),
 db.prepare(`DELETE FROM sessions WHERE user_id=? AND ${updated}`).bind(user.id,user.id,nextHash),
 db.prepare(`DELETE FROM site_identities WHERE user_id=? AND ${updated}`).bind(user.id,user.id,nextHash),
 db.prepare(`DELETE FROM auth_challenges WHERE user_id=? AND ${updated}`).bind(user.id,user.id,nextHash),
 ...(epiOnly?[]:[db.prepare(`INSERT INTO sessions(token_hash,user_id,expires_at,email_verified,email_mfa_exempt,last_activity_at) SELECT ?,?,?,?,?,? WHERE ${updated}`)
  .bind(session.hash,user.id,session.expires,Number(emailMfaRequired()&&!mfaExempt),Number(mfaExempt),session.lastActivityAt,user.id,nextHash)])
]);if(!result[0].meta.changes)return fail('Le compte a changé. Reconnectez-vous avant de réessayer.',409);
await clearThrottle('password:'+user.id);
if(!epiOnly&&!mfaExempt)await linkSiteIdentity(req,user.id);
await securityEvent('password_changed',user.id);
const updatedAccount={...user,mustChangePassword:false};
const cookie=epiOnly?await rememberEpiDevice(req,updatedAccount):session.cookie;
if(!cookie)return fail('Connexion nécessaire.',401);
return Response.json({account:updatedAccount},{headers:{'Cache-Control':'private, no-store','Set-Cookie':cookie}});
}
return fail('Action inconnue.');}catch(e){console.error(e);return fail('Opération impossible. Réessayez.',503)}}
