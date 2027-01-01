<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared('
            ALTER TABLE brands ADD COLUMN archived_at timestamptz,
                ADD CONSTRAINT archived_not_live CHECK (archived_at IS NULL OR live IS NULL);
            ALTER TABLE releases ADD COLUMN withdrawn_at timestamptz;
        ');
    }

    public function down(): void
    {
        if (DB::table('releases')->whereNotNull('withdrawn_at')->exists() || DB::table('brands')->whereNotNull('archived_at')->exists()) {
            throw new RuntimeException('Downgrade would expose withdrawn brands or media. Retain the withdrawal schema.');
        }
        DB::unprepared('ALTER TABLE releases DROP COLUMN withdrawn_at; ALTER TABLE brands DROP CONSTRAINT archived_not_live, DROP COLUMN archived_at;');
    }
};
