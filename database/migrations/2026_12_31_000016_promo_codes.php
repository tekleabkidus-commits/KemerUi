<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
CREATE TABLE promos(brand uuid primary key references brands, document jsonb not null, version int not null default 1, updated_at timestamptz not null default now());
CREATE TABLE promo_codes(id uuid primary key, brand uuid not null references brands, code text not null check(char_length(code) between 1 and 24),
    amount int check(amount > 0), design text not null, rule text, own_rule text, starts_at timestamptz not null, ends_at timestamptz not null,
    enabled boolean not null default true, version int not null default 1, created_at timestamptz not null default now(), check(ends_at > starts_at));
CREATE INDEX promo_codes_schedule ON promo_codes(brand, ends_at, starts_at);
SQL);
    }

    public function down(): void
    {
        DB::unprepared('DROP TABLE promo_codes, promos');
    }
};
