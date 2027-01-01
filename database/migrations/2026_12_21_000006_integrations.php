<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
CREATE TABLE upload_grants(id uuid primary key,brand uuid not null references brands,actor bigint not null references users,
 input jsonb not null,received boolean not null default false,completed boolean not null default false, expires timestamptz not null);
CREATE TABLE integrations(id uuid primary key,brand uuid not null references brands,kind text not null,
 version integer not null default 1, settings jsonb not null, state text not null, observed_at timestamptz, snapshot jsonb);
CREATE UNIQUE INDEX placement_keys ON integrations (brand,(settings->>'placement_key')) WHERE kind='placements';
CREATE TABLE public_events(id text,placement uuid references integrations,release uuid references releases,kind text not null,occurred_at timestamptz not null,primary key(placement,id));
SQL);
    }

    public function down(): void
    {
        DB::unprepared('DROP TABLE public_events,integrations,upload_grants');
    }
};
