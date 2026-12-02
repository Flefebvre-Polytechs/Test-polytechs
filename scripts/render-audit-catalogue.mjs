import {gunzipSync} from 'node:zlib';
import {routineError} from '../lib/hub.ts';

export function installAuditCatalogue(db, encoded) {
  if (!encoded) return null;
  if (encoded.length > 131072 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) throw Error('Format d’import invalide.');
  const entry = JSON.parse(gunzipSync(Buffer.from(encoded, 'base64'), {maxOutputLength: 524288}).toString('utf8'));
  const {id, routine} = entry ?? {};
  if (typeof id !== 'string' || !/^catalogue-[a-z0-9-]{1,85}$/.test(id) || routine?.mode !== 'catalog' ||
    routine.repeat !== 'none' || routine.archivedAt || routineError(routine) || !routine.teams.length)
    throw Error('Modèle d’audit invalide.');
  if (db.prepare('SELECT 1 FROM hub_routines WHERE id=?').get(id)) return {status: 'existing'};
  const findTeam = db.prepare('SELECT 1 FROM teams WHERE id=?');
  if (routine.teams.some(team => !findTeam.get(team))) throw Error('Service inconnu sur le modèle d’audit.');
  // Deployment retries leave edits and archived models intact.
  const result = db.prepare(`INSERT INTO hub_routines (id,data,revision,updated_at) VALUES (?,?,1,?)
    ON CONFLICT(id) DO NOTHING`).run(id, JSON.stringify(routine), new Date().toISOString());
  return result.changes ? {status: 'inserted', questions: routine.questions.length} : {status: 'existing'};
}
