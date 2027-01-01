<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/** The website can answer that a player has to deposit first. */
return new class extends Migration
{
    private static function allow(string $more): void
    {
        foreach (['promo_players' => ['state', "'wait', 'ok', 'fail', 'used', 'end'"], 'promo_redeemed' => ['result', "'ok', 'fail', 'used', 'expired'"], 'promo_tests' => ['result', "'ok', 'fail'"]] as $table => [$column, $values]) {
            DB::unprepared("ALTER TABLE $table DROP CONSTRAINT {$table}_{$column}_check, ADD CONSTRAINT {$table}_{$column}_check CHECK ($column IN ($values$more))");
        }
    }

    public function up(): void
    {
        self::allow(", 'deposit'");
    }

    public function down(): void
    {
        // These players can press Redeem again, so nothing of theirs is lost.
        DB::unprepared("UPDATE promo_players SET state = 'wait' WHERE state = 'deposit'; DELETE FROM promo_redeemed WHERE result = 'deposit'; UPDATE promo_tests SET result = NULL, answered_at = NULL WHERE result = 'deposit'");
        self::allow('');
    }
};
