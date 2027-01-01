<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
ALTER TABLE media ADD COLUMN uploader bigint REFERENCES users,
 ADD COLUMN width integer, ADD COLUMN height integer, ADD COLUMN failed_step text;
UPDATE media m SET uploader=(SELECT actor FROM audit a WHERE a.brand=m.brand AND a.event='upload' AND a.target=m.id::text LIMIT 1);
SQL);
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE media DROP COLUMN uploader,DROP COLUMN width,DROP COLUMN height,DROP COLUMN failed_step');
    }
};
