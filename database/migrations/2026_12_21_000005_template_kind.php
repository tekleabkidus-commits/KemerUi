<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement("ALTER TABLE documents ADD COLUMN template_kind text NOT NULL DEFAULT 'page'");
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE documents DROP COLUMN template_kind');
    }
};
