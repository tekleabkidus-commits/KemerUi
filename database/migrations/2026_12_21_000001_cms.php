<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
CREATE TABLE workspaces(id uuid primary key,name text not null,owner bigint not null references users);
CREATE TABLE brands(id uuid primary key, workspace uuid not null references workspaces,name text not null, live uuid, origins jsonb not null default '[]');
CREATE TABLE members(brand uuid references brands, staff bigint references users, role text not null check(role in ('Administrator','Editor','Publisher','Viewer')), inbox boolean default false, primary key(brand,staff));
CREATE TABLE audit(id bigserial primary key, brand uuid references brands, actor bigint references users, event text, target text, version int, result text default 'success', created_at timestamptz default now());
CREATE TABLE documents(id uuid primary key, brand uuid not null references brands, kind text not null, name text not null, slug text, version int not null default 1, document jsonb not null, archived boolean default false, updated_at timestamptz default now(), unique(brand,id), unique(brand,kind,slug));
CREATE TABLE releases(id uuid primary key,brand uuid not null references brands, actor bigint references users, target text, manifest jsonb not null, created_at timestamptz default now(), unique(brand,id));
ALTER TABLE brands ADD FOREIGN KEY(id,live) REFERENCES releases(brand,id);
CREATE TABLE operations(id uuid primary key,brand uuid not null references brands,actor bigint references users,request_key text not null,digest text not null, candidate jsonb not null,status text not null, reason text, due timestamptz, release uuid, created_at timestamptz default now(),unique(brand,actor,request_key),foreign key(brand,release) references releases(brand,id));
CREATE TABLE outbox(release uuid primary key references releases, delivered_at timestamptz);
CREATE TABLE previews(id uuid primary key,brand uuid references brands,actor bigint references users,snapshot jsonb not null,expires timestamptz);
CREATE TABLE media(id uuid primary key,brand uuid not null references brands,name text not null,mime text,bytes int, state text not null, variants jsonb default '[]', created_at timestamptz default now());
CREATE TABLE submissions(id uuid primary key,brand uuid not null,form uuid not null,revision uuid,request_key text not null,body text not null,created_at timestamptz default now(),expires timestamptz, unique(form,request_key),foreign key(brand,form) references documents(brand,id));
SQL);
    }

    public function down(): void
    {
        DB::unprepared('DROP TABLE submissions,media,previews,outbox,operations,releases,documents,audit,members,brands,workspaces');
    }
};
