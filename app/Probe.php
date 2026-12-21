<?php

namespace App;

use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Cache;

class Probe implements ShouldQueue
{
    use Queueable;

    public function __construct(public string $id) {}

    public function handle()
    {
        Cache::put($this->id, true, 60);
    }
}
