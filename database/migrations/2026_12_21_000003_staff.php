<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
ALTER TABLE users ADD COLUMN mfa_secret text, ADD COLUMN mfa_recovery text,
 ADD COLUMN mfa_step bigint, ADD COLUMN preferences jsonb NOT NULL DEFAULT '{}';
ALTER TABLE members ADD COLUMN version int NOT NULL DEFAULT 1, ADD COLUMN suspended boolean NOT NULL DEFAULT false;
CREATE TABLE invitations(
 id uuid PRIMARY KEY,brand uuid NOT NULL REFERENCES brands,actor bigint NOT NULL REFERENCES users,
 email varchar(254) NOT NULL,role text NOT NULL CHECK(role in ('Administrator','Editor','Publisher','Viewer')),
 inbox boolean NOT NULL DEFAULT false,token_hash text NOT NULL UNIQUE,
 status text NOT NULL DEFAULT 'pending' CHECK(status in ('pending','expired','accepted','revoked')),
 expires_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 request_key text NOT NULL, digest text NOT NULL, UNIQUE(brand,actor,request_key)
);
CREATE UNIQUE INDEX pending_invite ON invitations(brand,email) WHERE status='pending';
SQL);
    }

    public function down(): void
    {
        DB::unprepared('DROP TABLE invitations; ALTER TABLE members DROP COLUMN suspended,DROP COLUMN version; ALTER TABLE users DROP COLUMN mfa_secret,DROP COLUMN mfa_recovery,DROP COLUMN mfa_step,DROP COLUMN preferences');
    }
};
