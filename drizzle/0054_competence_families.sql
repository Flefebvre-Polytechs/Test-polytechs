CREATE TABLE competence_families (
  id TEXT PRIMARY KEY NOT NULL,
  parent_id TEXT REFERENCES competence_families(id),
  name TEXT NOT NULL,
  name_key TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1,
  CHECK (parent_id IS NULL OR parent_id <> id)
);
CREATE UNIQUE INDEX competence_families_sibling_name
  ON competence_families (COALESCE(parent_id,''),name_key);
CREATE INDEX competence_families_parent ON competence_families (parent_id);

ALTER TABLE competence_library ADD COLUMN family_id TEXT REFERENCES competence_families(id);
CREATE UNIQUE INDEX competence_library_family_skill ON competence_library (family_id,name_key);
