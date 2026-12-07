import {mkdir,readFile,readdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {pbkdf2Sync,randomBytes,randomUUID} from 'node:crypto';
import {emailMfaExemptEmail,emailMfaRequired} from '../lib/security-mail.ts';
import {backfillCompetenceFamilies,migrateCompetenceLibrary} from './competence-library-migration.mjs';
import {installQualitySource} from './render-quality-source.mjs';
import {installAuditCatalogue} from './render-audit-catalogue.mjs';

const dir=process.env.POLYTECHS_DATA_DIR;
if(!dir)throw Error('POLYTECHS_DATA_DIR must point to a persistent disk.');
await mkdir(dir,{recursive:true});
const db=new DatabaseSync(resolve(dir,'polytechs.sqlite'));
db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS render_schema_migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL)');
for(const name of (await readdir('drizzle')).filter(x=>/^\d{4}_.+\.sql$/.test(x)).sort()){
  if(db.prepare('SELECT 1 FROM render_schema_migrations WHERE name=?').get(name))continue;
  const sql=await readFile(join('drizzle',name),'utf8');
  db.exec('BEGIN IMMEDIATE');
  try{
    db.exec(sql);
    if(name==='0052_competence_library.sql')migrateCompetenceLibrary(db);
    if(name==='0054_competence_families.sql')backfillCompetenceFamilies(db);
    db.prepare('INSERT INTO render_schema_migrations VALUES (?,?)').run(name,new Date().toISOString());
    db.exec('COMMIT');
  }
  catch(error){db.exec('ROLLBACK');throw Error(`Migration ${name} failed`,{cause:error})}
  console.log('Applied',name);
}
const count=db.prepare('SELECT count(*) AS n FROM users').get().n;
if(count===0){
  const email=process.env.RENDER_INITIAL_ADMIN_EMAIL?.trim().toLowerCase()||'';
  const username=process.env.RENDER_INITIAL_ADMIN_USERNAME?.trim().toLowerCase()||(email?'u.'+randomUUID().replaceAll('-',''):'');
  const password=process.env.RENDER_INITIAL_ADMIN_PASSWORD;
  if(!username||!password||!/^[a-z0-9._-]{3,40}$/.test(username)||password.length<16||(email&&!/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(email)))throw Error('First start requires RENDER_INITIAL_ADMIN_EMAIL (or legacy RENDER_INITIAL_ADMIN_USERNAME) and a password of at least 16 characters.');
  const salt=randomBytes(16),hash=pbkdf2Sync(password,salt,600000,32,'sha256');
  db.prepare('INSERT INTO users(id,username,display_name,role,password_hash,must_change_password,created_at,email) VALUES (?,?,?,?,?,1,?,?)').run(randomUUID(),username,email?'Administrateur':username,'admin',`pbkdf2:600000:${salt.toString('hex')}:${hash.toString('hex')}`,new Date().toISOString(),email||null);
  console.log('Initial administrator created; change the password on first login.');
}
const exemptEmail=emailMfaExemptEmail();
const matches=exemptEmail&&emailMfaRequired()
  ? db.prepare('SELECT id FROM users WHERE lower(trim(email))=? LIMIT 2').all(exemptEmail)
  : [];
const exemptAccount=matches.length===1?matches[0]:undefined;
// Removing the setting invalidates old exemption sessions, including after a later reactivation.
db.prepare('DELETE FROM sessions WHERE email_mfa_exempt=1 AND user_id IS NOT ?').run(exemptAccount?.id??null);
if(process.env.POLYTECHS_EMAIL_MFA_EXEMPT_EMAIL){
  if(exemptAccount)console.log('Email MFA exemption active for one account.');
  else console.warn('Email MFA exemption inactive: expected one matching account with email MFA enabled.');
}
try {
  const audit = installAuditCatalogue(db, process.env.POLYTECHS_AUDIT_CATALOGUE_B64);
  if (audit?.status === 'inserted') console.log('Audit catalogue imported:', audit.questions, 'control points.');
  if (audit?.status === 'existing') console.log('Audit catalogue already installed.');
} catch {
  console.error('Audit catalogue import failed.');
}
db.close();

try {
  await installQualitySource(dir, process.env);
} catch (error) {
  console.error('QSSE quality source could not be installed:', error instanceof Error ? error.message : 'Unknown error.');
}

const {installVgpSource}=await import('./render-vgp-source.mjs');
installVgpSource(dir,process.env);
