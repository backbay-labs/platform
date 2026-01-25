-- Model Registry PK migration
-- Moves model registry tables to tenant-aware composite primary keys.

BEGIN;

ALTER TABLE models ADD COLUMN IF NOT EXISTS tenant_id TEXT;
ALTER TABLE models ADD COLUMN IF NOT EXISTS latest_published_at TIMESTAMPTZ;

ALTER TABLE tenant_visibility ADD COLUMN IF NOT EXISTS owner_tenant_id TEXT;

UPDATE tenant_visibility
SET owner_tenant_id = tenant_id
WHERE owner_tenant_id IS NULL;

UPDATE models m
SET tenant_id = v.tenant_id
FROM model_versions v
WHERE m.tenant_id IS NULL
  AND v.model_id = m.model_id;

UPDATE models m
SET latest_published_at = sub.max_published
FROM (
    SELECT tenant_id, model_id, MAX(published_at) AS max_published
    FROM model_versions
    GROUP BY tenant_id, model_id
) sub
WHERE m.latest_published_at IS NULL
  AND m.tenant_id = sub.tenant_id
  AND m.model_id = sub.model_id;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM models WHERE tenant_id IS NULL OR model_id IS NULL) THEN
        RAISE EXCEPTION 'models has NULL tenant_id/model_id values';
    END IF;
    IF EXISTS (
        SELECT 1
        FROM models
        GROUP BY tenant_id, model_id
        HAVING COUNT(*) > 1
    ) THEN
        RAISE EXCEPTION 'models has duplicate tenant_id/model_id values';
    END IF;
    IF EXISTS (SELECT 1 FROM model_versions WHERE tenant_id IS NULL OR model_id IS NULL OR version IS NULL) THEN
        RAISE EXCEPTION 'model_versions has NULL tenant_id/model_id/version values';
    END IF;
    IF EXISTS (
        SELECT 1
        FROM model_versions
        GROUP BY tenant_id, model_id, version
        HAVING COUNT(*) > 1
    ) THEN
        RAISE EXCEPTION 'model_versions has duplicate tenant_id/model_id/version values';
    END IF;
    IF EXISTS (SELECT 1 FROM tenant_visibility WHERE tenant_id IS NULL OR owner_tenant_id IS NULL OR model_id IS NULL) THEN
        RAISE EXCEPTION 'tenant_visibility has NULL tenant_id/owner_tenant_id/model_id values';
    END IF;
    IF EXISTS (
        SELECT 1
        FROM tenant_visibility
        GROUP BY tenant_id, owner_tenant_id, model_id
        HAVING COUNT(*) > 1
    ) THEN
        RAISE EXCEPTION 'tenant_visibility has duplicate tenant_id/owner_tenant_id/model_id values';
    END IF;
END $$;

ALTER TABLE models DROP CONSTRAINT IF EXISTS models_pkey;
ALTER TABLE models ADD CONSTRAINT models_pkey PRIMARY KEY (tenant_id, model_id);

ALTER TABLE model_versions DROP CONSTRAINT IF EXISTS model_versions_pkey;
ALTER TABLE model_versions
    ADD CONSTRAINT model_versions_pkey PRIMARY KEY (tenant_id, model_id, version);

ALTER TABLE tenant_visibility DROP CONSTRAINT IF EXISTS tenant_visibility_pkey;
ALTER TABLE tenant_visibility
    ADD CONSTRAINT tenant_visibility_pkey PRIMARY KEY (tenant_id, owner_tenant_id, model_id);

CREATE INDEX IF NOT EXISTS models_model_id_idx ON models (model_id);
CREATE INDEX IF NOT EXISTS model_versions_model_id_idx ON model_versions (model_id);

COMMIT;
