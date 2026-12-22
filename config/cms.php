<?php

return [
    'hosted_test' => env('CMS_HOSTED_TEST', false),
    'purge_url' => env('CMS_PURGE_URL'),
    'events' => env('CMS_EVENTS_ENABLED', false),
    'provider_endpoints' => array_filter(explode(',', env('CMS_PROVIDER_ENDPOINTS', ''))),
    'forms' => env('CMS_FORMS_ENABLED', false),
];
