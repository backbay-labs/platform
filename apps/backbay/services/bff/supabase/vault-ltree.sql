-- =============================================================================
-- Vault ltree Support (Hierarchy Indexing)
-- =============================================================================
-- Run this after extensions.sql.
-- Adds a path_ltree column for fast subtree queries based on entry IDs.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS ltree;

ALTER TABLE vault_entries
  ADD COLUMN IF NOT EXISTS path_ltree ltree;

DO $$
DECLARE
  parent_col text;
  sql text;
BEGIN
  SELECT column_name
  INTO parent_col
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND table_name = 'vault_entries'
    AND column_name IN ('parentId', 'parent_id')
  LIMIT 1;

  IF parent_col IS NULL THEN
    UPDATE vault_entries
    SET path_ltree = text2ltree(replace(id, '-', ''))
    WHERE path_ltree IS NULL;
    RETURN;
  END IF;

  sql := format($fmt$
    WITH RECURSIVE tree AS (
      SELECT
        id,
        %1$I AS parent_id,
        text2ltree(replace(id, '-', '')) AS path_ltree
      FROM vault_entries
      WHERE %1$I IS NULL
      UNION ALL
      SELECT
        e.id,
        e.%1$I AS parent_id,
        t.path_ltree || text2ltree(replace(e.id, '-', ''))
      FROM vault_entries e
      JOIN tree t ON t.id = e.%1$I
    )
    UPDATE vault_entries e
    SET path_ltree = t.path_ltree
    FROM tree t
    WHERE e.id = t.id;
  $fmt$, parent_col);

  EXECUTE sql;

  UPDATE vault_entries
  SET path_ltree = text2ltree(replace(id, '-', ''))
  WHERE path_ltree IS NULL;
END;
$$;

CREATE OR REPLACE FUNCTION vault_entries_set_path_ltree()
RETURNS trigger AS $$
DECLARE
  parent_path ltree;
BEGIN
  IF TG_OP = 'INSERT' OR NEW."parentId" IS DISTINCT FROM OLD."parentId" THEN
    IF NEW."parentId" IS NULL THEN
      NEW.path_ltree := text2ltree(replace(NEW.id, '-', ''));
    ELSE
      SELECT path_ltree
      INTO parent_path
      FROM vault_entries
      WHERE id = NEW."parentId";

      IF parent_path IS NULL THEN
        RAISE EXCEPTION 'vault_entries parent % not found', NEW."parentId";
      END IF;

      NEW.path_ltree := parent_path || text2ltree(replace(NEW.id, '-', ''));
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION vault_entries_cascade_path_ltree()
RETURNS trigger AS $$
DECLARE
  old_path ltree := OLD.path_ltree;
  new_path ltree := NEW.path_ltree;
BEGIN
  IF pg_trigger_depth() > 1 THEN
    RETURN NEW;
  END IF;

  IF old_path IS DISTINCT FROM new_path THEN
    UPDATE vault_entries
    SET path_ltree = new_path || subpath(path_ltree, nlevel(old_path))
    WHERE path_ltree <@ old_path AND id <> NEW.id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'vault_entries'
      AND column_name = 'parentId'
  ) THEN
    DROP TRIGGER IF EXISTS vault_entries_set_path_ltree ON vault_entries;
    CREATE TRIGGER vault_entries_set_path_ltree
    BEFORE INSERT OR UPDATE OF "parentId" ON vault_entries
    FOR EACH ROW
    EXECUTE FUNCTION vault_entries_set_path_ltree();

    DROP TRIGGER IF EXISTS vault_entries_cascade_path_ltree ON vault_entries;
    CREATE TRIGGER vault_entries_cascade_path_ltree
    AFTER UPDATE OF "parentId" ON vault_entries
    FOR EACH ROW
    WHEN (OLD.path_ltree IS DISTINCT FROM NEW.path_ltree)
    EXECUTE FUNCTION vault_entries_cascade_path_ltree();
  END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS vault_entries_path_ltree_idx
  ON vault_entries
  USING GIST (path_ltree);
