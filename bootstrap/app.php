<?php

use App\ApiHeaders;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->prepend(ApiHeaders::class);
        $middleware->prependToGroup('web', [App\StudioAccounts::class, App\HostedOwner::class]);
        $middleware->appendToGroup('web', App\StudioSignIn::class);
        $middleware->prependToPriorityList(\Illuminate\Cookie\Middleware\EncryptCookies::class, App\StudioAccounts::class);
        $middleware->appendToPriorityList(\Illuminate\Session\Middleware\StartSession::class, App\StudioSignIn::class);
        $middleware->redirectGuestsTo(fn (Request $r) => '/admin/login'.($r->attributes->get('account_context') ? '?_account='.$r->attributes->get('account_context') : ''));
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        // Two actors can pass the slug preflight before either transaction
        // commits. Translate only the known document constraint, after rollback.
        $exceptions->render(function (UniqueConstraintViolationException $e, Request $request) {
            if ($request->is('api/*') && str_contains($e->errorInfo[2] ?? '', '"documents_brand_kind_slug_key"')) {
                return response()->json(['message' => 'Slug already taken.'], 409);
            }
        });
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api', 'api/*', 'public/v1', 'public/v1/*') || $request->expectsJson(),
        );
    })->create();
