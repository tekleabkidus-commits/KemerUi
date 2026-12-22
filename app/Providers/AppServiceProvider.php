<?php

namespace App\Providers;

use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Routing\Middleware\ThrottleRequestsWithRedis;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        // Redis DurationLimiter reserves the slot atomically across replicas.
        if (config('cache.default') === 'redis') {
            $this->app->bind(ThrottleRequests::class, ThrottleRequestsWithRedis::class);
        }
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        //
    }
}
