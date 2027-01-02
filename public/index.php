<?php

use Illuminate\Foundation\Application;
use Illuminate\Http\Request;

define('LARAVEL_START', microtime(true));

// Determine if the application is in maintenance mode...
if (file_exists($maintenance = __DIR__.'/../storage/framework/maintenance.php')) {
    require $maintenance;
}

// What every visitor gets, of a promo code or a published page, is given without starting the application...
require __DIR__.'/../app/PromoKept.php';
require __DIR__.'/../app/PageKept.php';
if ($kept = App\PromoKept::answer($_SERVER, null, $_POST) ?? App\PageKept::answer($_SERVER, $_GET)) {
    http_response_code($kept[2] ?? 200);
    foreach ($kept[0] as $header) {
        header($header);
    }
    echo $kept[1];

    return;
}

// Register the Composer autoloader...
require __DIR__.'/../vendor/autoload.php';

// Bootstrap Laravel and handle the request...
/** @var Application $app */
$app = require_once __DIR__.'/../bootstrap/app.php';

$app->handleRequest(Request::capture());
