<?php

// Synthetic same-origin host served only by the guarded CLI lab.
if (PHP_SAPI !== 'cli-server' || getenv('KEMER_TEST_LOCAL') !== 'yes') {
    exit(2);
}
if (preg_match('~^/lab/([0-9a-f-]{36})/(en|am)$~D', $_SERVER['REQUEST_URI'], $match)) {
    header('Cache-Control: no-store');
    echo '<!doctype html><meta name="viewport" content="width=device-width"><header>Lab host</header>';
    echo '<iframe style="width:100%;height:760px;border:0" src="/embed/pages/'.$match[1].'?locale='.$match[2].'"></iframe>';

    return;
}

return require __DIR__.'/../vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php';
