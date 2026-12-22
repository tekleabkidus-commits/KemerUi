<?php

require dirname(__DIR__).'/vendor/autoload.php';
$app = require dirname(__DIR__).'/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
if (! $app->environment('local') || getenv('KEMER_TEST_LOCAL') !== 'yes' || config('queue.default') !== 'redis') {
    exit(2);
}
$q = $app->make('queue')->connection();
$oldest = $q->creationTimeOfOldestPendingJob();
echo json_encode(['php' => PHP_VERSION, 'pending' => $q->pendingSize(), 'reserved' => $q->reservedSize(), 'delayed' => $q->delayedSize(),
    'oldest_pending_age_s' => $oldest === null ? null : time() - $oldest]);
