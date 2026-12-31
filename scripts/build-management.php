<?php

// Keeps contracts/openapi.yaml as a PHP file, for config/management.php.
$root = dirname(__DIR__);
require "$root/vendor/autoload.php";
$built = "$root/bootstrap/cache/management.php";
$config = require "$root/contracts/management.php";
file_put_contents("$built.new", '<?php return '.var_export($config, true).';'.PHP_EOL);
if ((require "$built.new") !== $config || ! rename("$built.new", $built)) {
    fwrite(STDERR, 'The contract was not kept.'.PHP_EOL);
    exit(1);
}
