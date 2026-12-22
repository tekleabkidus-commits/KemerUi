<?php

namespace App;

use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Storage;

final class HostedProbe implements ShouldQueue
{
    use Queueable;

    public int $tries = 1;

    public function __construct(public string $id, public string $digest) {}

    public function handle(): void
    {
        $ok = false;
        try {
            $ok = ! in_array(false, HostedTest::configuration(), true)
                && hash('sha256', decrypt(Storage::get($this->id), false)) === $this->digest
                && HostedTest::media();
        } catch (\Throwable) {
            // Never include subprocess output or connection details in the response.
        }
        Cache::put($this->id, $ok ? 'passed' : 'failed', 120);
    }
}
