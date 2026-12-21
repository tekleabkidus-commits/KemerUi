<?php

use App\Activate;
use App\Models\User;
use App\Probe;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schedule;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

Artisan::command('cms:owner {email} {workspace}', function () {
    $email = strtolower($this->argument('email'));
    $password = $this->secret('Password (minimum 14 characters)');
    validator(compact('email', 'password'), ['email' => 'required|email|unique:users', 'password' => 'required|string|min:14'])->validate();
    DB::transaction(function () use ($email, $password) {
        $user = User::create(['name' => strstr($email, '@', true), 'email' => $email, 'password' => $password]);
        DB::table('workspaces')->insert(['id' => Str::uuid(), 'name' => $this->argument('workspace'), 'owner' => $user->id]);
    });
    $this->info('Workspace created');
});
Schedule::call(function () {
    foreach (DB::table('operations')->whereIn('status', ['scheduled', 'queued'])->where(fn ($q) => $q->whereNull('due')->orWhere('due', '<=', now()))->limit(100)->pluck('id') as $id) {
        Activate::dispatch($id);
    }
    foreach (DB::table('outbox')->whereNull('delivered_at')->limit(100)->pluck('release') as $id) {
        Cache::put('released:'.$id, true, 3600);
        DB::table('outbox')->whereRelease($id)->update(['delivered_at' => now()]);
    }
    foreach (DB::table('upload_grants')->where('expires', '<', now())->limit(100)->get() as $grant) {
        DB::transaction(function () use ($grant) {
            $row = DB::table('upload_grants')->whereId($grant->id)->lockForUpdate()->first();
            if (! $row) {
                return;
            }
            if (! $row->completed) {
                Storage::delete('originals/'.$row->id);
            }
            DB::table('upload_grants')->whereId($row->id)->delete();
        });
    }
    DB::table('previews')->where('expires', '<', now())->delete();
    DB::table('submissions')->where('expires', '<', now())->delete();
})->everyMinute();

Artisan::command('cms:check', function () {
    $id = 'probe/'.Str::uuid();
    $this->line('PostgreSQL '.DB::selectOne('show server_version')->server_version);
    $store = Storage::disk();
    if (! $store->put($id, 'check') || $store->get($id) !== 'check') {
        throw new RuntimeException('Object storage failed');
    }
    $store->delete($id);
    $this->line('Private storage read and write OK');
    Probe::dispatch($id);
    for ($i = 0; $i < 20; $i++) {
        if (Cache::pull($id)) {
            $this->line('Queue and cache round trip OK');

            return 0;
        }
        sleep(1);
    }
    $this->error('Queue probe timed out');

    return 1;
});
