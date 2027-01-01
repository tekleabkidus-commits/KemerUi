<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement('CREATE TABLE receipts(brand uuid references brands,actor bigint references users,request_key text,digest text not null,response jsonb not null,created_at timestamptz default now(),primary key(brand,actor,request_key))');
    }

    public function down(): void
    {
        DB::statement('DROP TABLE receipts');
    }
};
