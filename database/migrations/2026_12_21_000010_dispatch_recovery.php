<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared("
            ALTER TABLE operations ADD COLUMN next_dispatch_at timestamptz;
            ALTER TABLE media ADD COLUMN next_dispatch_at timestamptz;
            CREATE INDEX operations_waiting ON operations(next_dispatch_at, created_at) WHERE status IN ('queued', 'scheduled');
            CREATE INDEX media_processing ON media(next_dispatch_at, created_at) WHERE state = 'processing';
        ");
    }

    public function down(): void
    {
        DB::unprepared('ALTER TABLE operations DROP COLUMN next_dispatch_at; ALTER TABLE media DROP COLUMN next_dispatch_at;');
    }
};
