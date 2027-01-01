<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
ALTER TABLE brands ADD COLUMN slug text, ADD COLUMN version integer NOT NULL DEFAULT 1;
UPDATE brands SET slug=id;
CREATE UNIQUE INDEX brand_slug ON brands(workspace,slug);
ALTER TABLE documents ADD COLUMN disabled boolean NOT NULL DEFAULT false;
ALTER TABLE media ADD COLUMN version integer NOT NULL DEFAULT 1, ADD COLUMN metadata jsonb NOT NULL DEFAULT '{}';
ALTER TABLE operations ADD COLUMN timezone text NOT NULL DEFAULT 'Africa/Addis_Ababa';
CREATE TABLE api_requests(actor bigint REFERENCES users, path text, request_key text, digest text NOT NULL, response jsonb NOT NULL, created_at timestamptz DEFAULT now(), PRIMARY KEY(actor,path,request_key));
SQL);
    }

    public function down(): void
    {
        DB::unprepared('DROP TABLE api_requests; ALTER TABLE operations DROP COLUMN timezone; ALTER TABLE media DROP COLUMN version,DROP COLUMN metadata; ALTER TABLE documents DROP COLUMN disabled;ALTER TABLE brands DROP COLUMN slug,DROP COLUMN version');
    }
};
