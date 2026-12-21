<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
 ALTER TABLE members ADD COLUMN also_editor boolean NOT NULL DEFAULT false,
 ADD COLUMN integration_access boolean NOT NULL DEFAULT false,
 ADD CHECK(NOT also_editor OR role='Publisher'),
 ADD CHECK(NOT integration_access OR role='Administrator');
 CREATE TABLE ownership_offers(workspace uuid PRIMARY KEY REFERENCES workspaces,brand uuid NOT NULL REFERENCES brands,
 actor bigint NOT NULL REFERENCES users, recipient bigint NOT NULL REFERENCES users,expires timestamptz NOT NULL);
SQL);
    }

    public function down(): void
    {
        DB::unprepared('DROP TABLE ownership_offers; ALTER TABLE members DROP COLUMN also_editor, DROP COLUMN integration_access');
    }
};
