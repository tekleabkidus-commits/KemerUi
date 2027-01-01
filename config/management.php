<?php

// Reading the contract takes a tenth of a second, for every request. So
// deploy/build.sh keeps the result as PHP. Without that file, on a developer's
// computer, the contract is read each time and a change shows at once.
$built = base_path('bootstrap/cache/management.php');

return require is_file($built) ? $built : base_path('contracts/management.php');
