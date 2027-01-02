<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/** A code that is over stays in the widget for some hours, and ends by itself when the website refuses it for too many players. */
return new class extends Migration
{
    public function up(): void
    {
        // `finished_at`: a live code was switched off, by a person or by the players whom the website refused one after the other (`refused`).
        // `places`: for how many players the code is, when the person says so. `used_up`: all of them took it, which the website's refusals or the person who ended it say.
        // `shows_end` is false for what was there before: a code that is over already doesn't come back into the widget.
        DB::unprepared(<<<'SQL'
ALTER TABLE promo_codes ADD COLUMN finished_at timestamptz, ADD COLUMN refused int, ADD COLUMN places int CHECK (places > 0), ADD COLUMN used_up boolean NOT NULL DEFAULT false, ADD COLUMN shows_end boolean NOT NULL DEFAULT true;
UPDATE promo_codes SET shows_end = false WHERE ends_at <= now() OR NOT enabled;
ALTER TABLE promo_players ADD COLUMN redeemed_at timestamptz;
CREATE TABLE promo_refused(code uuid not null references promo_codes on delete cascade, player text not null, place text not null, created_at timestamptz not null default now(), primary key(code, player));
CREATE INDEX promo_refused_place ON promo_refused(code, place);
SQL);
    }

    public function down(): void
    {
        DB::unprepared('DROP TABLE promo_refused; ALTER TABLE promo_players DROP COLUMN redeemed_at; ALTER TABLE promo_codes DROP COLUMN finished_at, DROP COLUMN refused, DROP COLUMN places, DROP COLUMN used_up, DROP COLUMN shows_end');
    }
};
