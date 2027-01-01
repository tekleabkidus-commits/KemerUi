<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        // Only validate new writes. Legacy entries still pass through the
        // public reader's scope check. State-only withdrawal must always work.
        DB::unprepared(<<<'SQL'
CREATE OR REPLACE FUNCTION cms_check_placement_scope() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'UPDATE' AND (NEW.brand, NEW.kind) IS DISTINCT FROM (OLD.brand, OLD.kind) THEN
        RAISE EXCEPTION 'Integration scope is immutable' USING ERRCODE = '23514';
    END IF;
    IF NEW.kind = 'placements' AND NOT EXISTS (
        SELECT 1 FROM documents WHERE brand = NEW.brand
        AND id = (NEW.settings->>'target_public_id')::uuid
        AND kind IN ('pages','modules') AND kind = (NEW.settings->>'target_kind') || 's'
    ) THEN
        RAISE EXCEPTION 'Invalid placement target' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER placement_scope BEFORE INSERT OR UPDATE OF brand, kind, settings ON integrations
    FOR EACH ROW EXECUTE FUNCTION cms_check_placement_scope();
CREATE OR REPLACE FUNCTION cms_check_event_scope() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM integrations i JOIN releases r ON r.brand = i.brand
        WHERE i.id = NEW.placement AND i.kind = 'placements' AND r.id = NEW.release
    ) THEN
        RAISE EXCEPTION 'Invalid placement release' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER event_scope BEFORE INSERT OR UPDATE OF placement, release ON public_events
    FOR EACH ROW EXECUTE FUNCTION cms_check_event_scope();
SQL);
    }

    public function down(): void
    {
        throw new LogicException('Retain placement checks during application rollback.');
    }
};
