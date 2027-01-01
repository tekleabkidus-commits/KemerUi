<?php

// Trusted local terminal only. Pipe the encoded verifier directly to a secret manager.
require dirname(__DIR__).'/vendor/autoload.php';

use Symfony\Component\Console\Helper\QuestionHelper;
use Symfony\Component\Console\Input\ArgvInput;
use Symfony\Component\Console\Output\ConsoleOutput;
use Symfony\Component\Console\Question\Question;

if (PHP_SAPI !== 'cli' || ! stream_isatty(STDIN) || stream_isatty(STDOUT)) {
    exit(1);
}
$read = fn ($label) => (new QuestionHelper)->ask(new ArgvInput, (new ConsoleOutput)->getErrorOutput(),
    (new Question($label))->setHidden(true)->setHiddenFallback(false));
$password = $read('New owner password (20–72 printable ASCII characters): ');
if (! is_string($password) || ! preg_match('/^[!-~]{20,72}$/D', $password)
    || $password !== $read('Confirm password: ')) {
    fwrite(STDERR, "Invalid password or mismatch.\n");
    exit(1);
}
echo base64_encode(password_hash($password, PASSWORD_BCRYPT, ['cost' => 12]));
