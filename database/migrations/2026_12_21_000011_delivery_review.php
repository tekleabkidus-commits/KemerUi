<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared("
            ALTER TABLE outbox ADD COLUMN attempted_at timestamptz,
                ADD COLUMN created_at timestamptz NOT NULL DEFAULT now(),
                ADD COLUMN purge_required boolean NOT NULL DEFAULT false,
                ADD COLUMN purge_attempted_at timestamptz,
                ADD COLUMN purged_at timestamptz;
            CREATE INDEX cache_pending ON outbox(coalesce(attempted_at, created_at), release) WHERE delivered_at IS NULL;
            CREATE INDEX purge_pending ON outbox(coalesce(purge_attempted_at, created_at), release) WHERE purge_required AND purged_at IS NULL;
            ALTER TABLE previews ADD COLUMN review jsonb, ADD COLUMN opened_at timestamptz;
        ");
    }

    public function down(): void
    {
        throw new LogicException('Retain delivery receipts and preview bindings on application rollback.');
    }
};
