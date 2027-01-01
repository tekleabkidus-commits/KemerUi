<?php

namespace App;

use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Cache;

class Probe implements ShouldQueue
{
    use Queueable;

    public function __construct(public string $id, public ?int $tick = null) {}

    public function handle()
    {
        if (isset($this->tick)) {
            // Old messages drained after an outage cannot mask a stale scheduler.
            Cache::put($this->id, $this->tick, 300);
        } else {
            Cache::put($this->id, true, 60);
        }
    }
}
