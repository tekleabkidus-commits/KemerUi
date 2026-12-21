<?php

namespace App;

class Provider
{
    public static function check($config)
    {
        $url = $config->approved_endpoint;
        $parts = parse_url($url);
        abort_unless($parts && ($parts['scheme'] ?? null) === 'https' && isset($parts['host']) && ! array_intersect(array_keys($parts), ['user', 'pass', 'fragment', 'query']) && filter_var($url, FILTER_VALIDATE_URL), 422, 'Use an approved HTTPS endpoint without secrets.');
        abort_unless(in_array($url, config('cms.provider_endpoints'), true), 422, 'Endpoint has not been approved by operations.');
        abort_if(isset($config->secret_reference) && ! preg_match('/^[A-Z][A-Z0-9_]{2,79}$/D', $config->secret_reference), 422, 'Use a secret reference name.');
        abort_if(array_diff($config->allowed_module_types, ['leaderboard', 'results_feed', 'agent_directory', 'statistics']), 422, 'Unsupported source type.');
    }

    // Boundary for normalized output of a separately approved server-side adapter.
    public static function projection(string $bytes, string $expected)
    {
        abort_if(strlen($bytes) > 1048576, 413);
        $data = json_decode($bytes, false, 32);
        abort_unless(is_object($data) && ($data->kind ?? null) === $expected, 422, 'Unexpected provider content.');
        Contract::schema('dataset_snapshot', $data, 'DatasetContent');
        self::records($data);

        return $data;
    }

    public static function records($data)
    {
        $ids = [];
        foreach ($data->records as $record) {
            abort_if(isset($ids[$record->id]), 422, 'Duplicate record ID.');
            $ids[$record->id] = true;
            abort_if(strtotime($record->observed_at) > now()->timestamp, 422, 'Observation is in the future.');
            if (isset($record->event_at)) {
                abort_if(strtotime($record->event_at) > strtotime($record->observed_at), 422, 'Event follows observation.');
            }
        }
    }
}
