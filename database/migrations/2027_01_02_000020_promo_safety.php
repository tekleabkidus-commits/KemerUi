<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/** A new code waits until a person shows it to all players, and everything can stop at once. */
return new class extends Migration
{
    public function up(): void
    {
        // `confirmed_at`: a person showed the code to all players. What was there before counts as shown, so nothing running changes.
        // `worked_at`: a player got the bonus, or only had to deposit first.
        // `stopped_at`: everything of the brand is off the websites until a person starts it again.
        DB::unprepared(<<<'SQL'
ALTER TABLE promo_codes ADD COLUMN confirmed_at timestamptz, ADD COLUMN worked_at timestamptz;
UPDATE promo_codes SET confirmed_at = now(), worked_at = (SELECT min(created_at) FROM promo_redeemed WHERE code = promo_codes.id AND result IN ('ok', 'deposit'));
ALTER TABLE promo_personal ADD COLUMN stopped_at timestamptz;
SQL);
    }

    public function down(): void
    {
        DB::unprepared('ALTER TABLE promo_personal DROP COLUMN stopped_at; ALTER TABLE promo_codes DROP COLUMN confirmed_at, DROP COLUMN worked_at');
    }
};
