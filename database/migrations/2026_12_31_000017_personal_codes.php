<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
CREATE TABLE promo_personal(brand uuid primary key references brands, enabled boolean not null default true, days int not null default 7 check(days between 1 and 60),
    words jsonb not null default '{}', testers jsonb not null default '[]', dismissed jsonb not null default '[]', file text, uploaded_at timestamptz, version int not null default 1);
CREATE TABLE promo_players(id uuid primary key, brand uuid not null references brands, player text not null check(char_length(player) between 3 and 32),
    code text not null check(char_length(code) between 1 and 24), key text not null, amount int not null check(amount > 0), design text not null check(design in ('vip', 'gift', 'gem')),
    message text, rule text, starts_at timestamptz, ends_at timestamptz not null, state text not null default 'wait' check(state in ('wait', 'ok', 'fail', 'used', 'end')),
    seen boolean not null default false, pressed boolean not null default false,
    uploaded_at timestamptz not null default now(), place int not null default 0, unique(brand, key));
CREATE INDEX promo_players_player ON promo_players(brand, player);
CREATE INDEX promo_players_list ON promo_players(brand, uploaded_at desc, place);
CREATE TABLE promo_redeemed(code uuid not null references promo_codes on delete cascade, player text not null check(char_length(player) between 3 and 32),
    result text not null check(result in ('ok', 'fail', 'used', 'expired')), created_at timestamptz not null default now(), primary key(code, player));
CREATE TABLE promo_counts(code uuid primary key references promo_codes on delete cascade, seen int not null default 0, pressed int not null default 0);
CREATE TABLE promo_tests(brand uuid not null references brands, item text not null, until timestamptz not null, result text check(result in ('ok', 'fail')), answered_at timestamptz, primary key(brand, item));
SQL);
    }

    public function down(): void
    {
        DB::unprepared('DROP TABLE promo_tests, promo_counts, promo_redeemed, promo_players, promo_personal');
    }
};
