<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
ALTER TABLE workspaces ADD COLUMN preferences jsonb NOT NULL DEFAULT '{}', ADD COLUMN version integer NOT NULL DEFAULT 1;
ALTER TABLE submissions ADD COLUMN status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','reviewed','closed')), ADD COLUMN version integer NOT NULL DEFAULT 1;
SQL);
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE submissions DROP COLUMN status, DROP COLUMN version');
        DB::statement('ALTER TABLE workspaces DROP COLUMN preferences, DROP COLUMN version');
    }
};
