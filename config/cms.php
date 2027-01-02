<?php

return [
    'mfa_enabled' => env('CMS_MFA_ENABLED', false),
    'persistent_sign_in' => env('CMS_PERSISTENT_SIGN_IN', true),
    'hosted_test' => env('CMS_HOSTED_TEST', false),
    'test_password_only_owner' => env('CMS_TEST_PASSWORD_ONLY_OWNER'),
    'purge_url' => env('CMS_PURGE_URL'),
    'events' => env('CMS_EVENTS_ENABLED', false),
    'provider_endpoints' => array_filter(explode(',', env('CMS_PROVIDER_ENDPOINTS', ''))),
    'forms' => env('CMS_FORMS_ENABLED', false),
    // Seconds that one server keeps what all visitors of a promo code get. 0 asks the database each time.
    'promo_keep' => (int) env('CMS_PROMO_KEEP', 3),
    // The same for published pages and their pictures.
    'page_keep' => (int) env('CMS_PAGE_KEEP', 3),
];
