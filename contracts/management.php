<?php

// The API that contracts/openapi.yaml describes, as config('management').
use Symfony\Component\Yaml\Parser;

// The trusted source document uses more than 128 aliases for common fields.
$spec = (new Parser(maxAliasesForCollections: 512))->parseFile(__DIR__.'/openapi.yaml');
$operations = [];
foreach ($spec['paths'] as $path => $methods) {
    if (! str_starts_with($path, '/api/v1/')) {
        continue;
    }
    foreach ($methods as $method => $op) {
        $operations[$op['operationId']] = [
            'path' => $path, 'method' => $method, 'headers' => array_map(fn ($p) => basename($p['$ref'] ?? ''), $op['parameters'] ?? []),
            'input' => $op['requestBody']['content']['application/json']['schema'] ?? null,
            'responses' => array_keys($op['responses']),
            'status' => (int) array_key_first($op['responses']),
            'output' => reset($op['responses'])['content']['application/json']['schema'] ?? null,
        ];
    }
}

return ['operations' => $operations, 'schemas' => $spec['components']['schemas']];
