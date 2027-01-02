<?php

use App\AdminHeaders;
use App\Api\Assets;
use App\Api\Gateway;
use App\AuditDenials;
use App\BrandCopies;
use App\BrandLifecycle;
use App\Delivery;
use App\DestinationReview;
use App\Documents;
use App\GoLive;
use App\Inbox;
use App\Invitations;
use App\Media;
use App\Once;
use App\Ownership;
use App\PageCopies;
use App\PageKept;
use App\Promo;
use App\PromoDelivery;
use App\PromoKept;
use App\PromoPersonal;
use App\PromoTests;
use App\PublicApi;
use App\Publishing;
use App\Scope;
use App\SecondFactor;
use App\Studio;
use App\StudioWorkspace;
use App\Websites;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;

Route::middleware(AdminHeaders::class)->group(function () {
    Route::view('/', 'admin');
    Route::view('/admin/reset/{token}', 'admin')->name('password.reset');
    Route::view('/admin/{path?}', 'admin')->where('path', '.*')->name('login');
});
Route::prefix('api/v1')->group(function () {
    Route::post('session', [Studio::class, 'login'])->middleware('throttle:6,1,session-');
    Route::post('recovery', [Studio::class, 'reset'])->middleware('throttle:4,1,recovery-');
    Route::post('invitations/accept', [Invitations::class, 'accept'])->middleware('throttle:10,1,invitations-accept-');
    Route::middleware('auth')->group(function () {
        Route::delete('session', [Studio::class, 'logout']);
        Route::get('mfa', [SecondFactor::class, 'status']);
        Route::post('mfa/enroll', [SecondFactor::class, 'begin'])->middleware('throttle:6,1,mfa-enroll-');
        Route::post('mfa/verify', [SecondFactor::class, 'verify'])->middleware('throttle:6,1,mfa-verify-');
    });
    Route::middleware(['auth', SecondFactor::class, AuditDenials::class])->group(function () {
        Route::match(['post', 'put'], 'mfa/replacement', [SecondFactor::class, 'replace'])->middleware('throttle:6,1,mfa-replacement-');
        Route::match(['get', 'patch'], 'profile', [SecondFactor::class, 'profile']);
        Route::delete('sessions/{id}', [SecondFactor::class, 'revoke']);
        Route::prefix('studio')->group(function () {
            Route::get('session', [Studio::class, 'session']);
            Route::get('brands', fn () => Scope::brands(auth()->id())->get());
            Route::post('brands', [Studio::class, 'create']);
            Route::post('brands/clone-review', [BrandCopies::class, 'review']);
            Route::prefix('brands/{brand}')->whereUuid('brand')->group(function () {
                Route::match(['get', 'put'], 'workspace', [StudioWorkspace::class, 'workspace'])->middleware('throttle:60,1,workspace-');
                Route::get('archive', [StudioWorkspace::class, 'archive']);
                Route::post('archive/{kind}/{id}/restore', [StudioWorkspace::class, 'restore'])->whereIn('kind', array_merge(Documents::KINDS, ['media']))->whereUuid('id')->middleware('throttle:30,1,private-restore-');
                Route::get('previews', [StudioWorkspace::class, 'previews']);
                Route::get('integrations/{kind}', [StudioWorkspace::class, 'integrations'])->whereIn('kind', ['placements', 'connectors']);
                Route::get('operations', [StudioWorkspace::class, 'operations']);
                Route::patch('submissions/{id}', [StudioWorkspace::class, 'submission'])->whereUuid('id');
                Route::match(['get', 'put', 'delete', 'post'], 'ownership', [Ownership::class, 'change'])->middleware('throttle:10,1,ownership-');
                Route::get('archive-review', [BrandLifecycle::class, 'review']);
                Route::post('archive', [BrandLifecycle::class, 'archive'])->middleware('throttle:5,1,brand-archive-');
                Route::post('restore', [BrandLifecycle::class, 'restore'])->middleware('throttle:5,1,brand-restore-');
                Route::get('destinations/consumers', [DestinationReview::class, 'consumers']);
                Route::post('destinations/check', [DestinationReview::class, 'check'])->middleware('throttle:60,1,destinations-check-');
                Route::get('members', [Studio::class, 'staff']);
                Route::get('invitations', [Invitations::class, 'index']);
                Route::post('invitations/{id}/renew', [Invitations::class, 'renew'])->whereUuid('id')->middleware('throttle:10,1,invitations-');
                Route::delete('invitations/{id}', [Invitations::class, 'revoke'])->whereUuid('id');
                Route::post('invitations', [Invitations::class, 'invite'])->middleware('throttle:10,1,invitations-');
                Route::match(['get', 'patch', 'delete'], 'members/{staff}', [Studio::class, 'staff'])->whereNumber('staff');
                Route::post('pages/copy-review', [PageCopies::class, 'handle']);
                Route::post('pages/copies', [PageCopies::class, 'handle'])->middleware(Once::class);
                Route::put('origins', [Studio::class, 'origins']);
                Route::post('origins/ignored', [Websites::class, 'ignore'])->middleware('throttle:60,1,origins-');
                Route::get('full-links', [Websites::class, 'full']);
                Route::post('full-links', [Websites::class, 'shorten'])->middleware('throttle:30,1,full-links-');
                Route::get('audit-events', [Studio::class, 'audit']);
                Route::get('audit-events/export', [Studio::class, 'audit'])->middleware('throttle:10,1,audit-export-');
                Route::get('promo', [Promo::class, 'read']);
                Route::put('promo', [Promo::class, 'save'])->middleware('throttle:120,1,promo-');
                Route::post('promo/codes', [Promo::class, 'add'])->middleware('throttle:120,1,promo-');
                Route::post('promo/codes/show', [Promo::class, 'show'])->middleware('throttle:120,1,promo-');
                // The button for an emergency has a limit of its own, so that other work never blocks it.
                Route::post('promo/stop', [Promo::class, 'stop'])->middleware('throttle:60,1,promo-stop-');
                Route::delete('promo/stop', [Promo::class, 'resume'])->middleware('throttle:60,1,promo-stop-');
                Route::put('promo/codes/{id}', [Promo::class, 'edit'])->whereUuid('id')->middleware('throttle:120,1,promo-');
                Route::delete('promo/codes/{id}', [Promo::class, 'remove'])->whereUuid('id')->middleware('throttle:120,1,promo-');
                Route::get('promo/holidays', [Promo::class, 'holidays']);
                Route::get('promo/results', [Promo::class, 'results']);
                Route::delete('promo/holidays/{holiday}', [Promo::class, 'dismiss']);
                Route::put('promo/testers', [PromoTests::class, 'testers'])->middleware('throttle:120,1,promo-');
                Route::post('promo/tests/{item}', [PromoTests::class, 'start'])->where('item', '[A-Za-z0-9_-]{1,40}')->middleware('throttle:120,1,promo-');
                Route::delete('promo/tests/{item}', [PromoTests::class, 'stop'])->where('item', '[A-Za-z0-9_-]{1,40}')->middleware('throttle:120,1,promo-');
                Route::get('promo/personal', [PromoPersonal::class, 'read']);
                Route::put('promo/personal', [PromoPersonal::class, 'save'])->middleware('throttle:120,1,promo-');
                Route::post('promo/personal/codes', [PromoPersonal::class, 'upload'])->middleware('throttle:30,1,promo-upload-');
                Route::match(['delete', 'post'], 'promo/personal/codes/{id}', [PromoPersonal::class, 'one'])->whereUuid('id')->middleware('throttle:120,1,promo-');
                // brand routes
                Route::match(['get', 'post'], 'media/{id}/usage', [Media::class, 'usage'])->whereUuid('id');
                Route::post('{kind}/{id}/restore-draft', [Publishing::class, 'restoreDraft'])->whereUuid('id')->whereIn('kind', Documents::KINDS);
                Route::get('{kind}/{id}/revisions', [Publishing::class, 'versions'])->whereUuid('id')->whereIn('kind', Documents::KINDS);
                Route::get('submissions', [Inbox::class, 'index']);
                Route::get('releases', [Publishing::class, 'history']);
                Route::get('jobs/{id}', [Publishing::class, 'job'])->whereUuid('id');
                Route::post('jobs/{id}/cancel', [Publishing::class, 'cancel'])->whereUuid('id');
                Route::post('releases/rollbacks', [Publishing::class, 'rollback']);
                Route::get('{kind}/{id}/impact', [Publishing::class, 'impact'])->whereIn('kind', Documents::KINDS)->whereUuid('id');
                Route::post('{kind}/{id}/previews', [Publishing::class, 'preview'])->middleware('throttle:30,1,preview-')->whereIn('kind', Documents::KINDS)->whereUuid('id');
                Route::delete('previews/{grant}', [Publishing::class, 'revoke'])->whereUuid('grant');
                Route::get('{kind}/{id}/publish', [GoLive::class, 'check'])->whereIn('kind', Documents::KINDS)->whereUuid('id');
                Route::post('{kind}/{id}/publish', [GoLive::class, 'publish'])->middleware('throttle:60,1,publish-')->whereIn('kind', Documents::KINDS)->whereUuid('id');
                Route::post('pages/{id}/back', [GoLive::class, 'back'])->whereUuid('id');
                Route::post('releases/back', [GoLive::class, 'back']);
                Route::post('pages/{id}/{state}', [GoLive::class, 'delivery'])->whereUuid('id')->whereIn('state', ['offline', 'online']);
                Route::post('{kind}/{id}/remove', [GoLive::class, 'remove'])->whereUuid('id')->whereIn('kind', array_diff(Documents::KINDS, ['settings', 'destinations']))->middleware('throttle:30,1,private-archive-');
                Route::post('{kind}/{id}/{action}', [Publishing::class, 'submit'])->whereIn('kind', Documents::KINDS)->whereUuid('id')->whereIn('action', ['archive', 'publications', 'rollbacks']);
                Route::get('{kind}', [Documents::class, 'index'])->whereIn('kind', array_diff(Documents::KINDS, ['destinations', 'settings']));
                Route::post('{kind}', [Documents::class, 'write'])->middleware('throttle:120,1,draft-')->whereIn('kind', Documents::KINDS)->middleware(Once::class);
                Route::get('destinations', fn ($brand) => (new Documents)->read($brand, 'destinations'));
                Route::put('destinations', fn ($brand) => (new Documents)->write(request(), $brand, 'destinations'))->middleware('throttle:120,1,draft-');
                foreach (['{kind}/{id}/draft', '{kind}/draft'] as $path) {
                    Route::get($path, [Documents::class, 'read'])->whereIn('kind', Documents::KINDS);
                    Route::put($path, [Documents::class, 'write'])->middleware('throttle:120,1,draft-')->whereIn('kind', Documents::KINDS);
                }
                Route::patch('media/{id}', [Media::class, 'metadata'])->whereUuid('id');
                Route::get('media', [Media::class, 'index']);
                Route::post('media/uploads', [Media::class, 'upload'])->middleware('throttle:20,1,upload-');
                Route::post('media/{id}/{action}', [Media::class, 'change'])->whereUuid('id')->whereIn('action', ['retry', 'archive']);
            });
        });
    });
});
Route::middleware(['auth', SecondFactor::class, AuditDenials::class])->group(function () {
    Route::put('api/v1/brands/{brand}/media/uploads/{id}/bytes', [Assets::class, 'receive'])->whereUuid(['brand', 'id'])->middleware('throttle:20,1,upload-bytes-');
    foreach (config('management.operations') as $name => $op) {
        if ($name === 'logout') {
            continue;
        }
        $route = Route::match([$op['method']], $op['path'], Gateway::class)->name('api.'.$name);
        if ($name === 'refreshConnector') {
            $route->middleware('throttle:6,1,connector-');
        } elseif ($name === 'createPagePreview') {
            $route->middleware('throttle:30,1,preview-');
        } elseif ($op['method'] === 'post' && str_ends_with($op['path'], '/media/uploads')) {
            $route->middleware('throttle:20,1,upload-');
        } elseif (in_array($op['method'], ['post', 'put', 'patch', 'delete'])) {
            $route->middleware('throttle:120,1,draft-');
        }
        if ($name === 'createInvitation') {
            $route->middleware('throttle:10,1,brands-invite-');
        }
        foreach ($route->parameterNames() as $param) {
            if ($param === 'userId') {
                $route->whereNumber($param);
            } else {
                $route->whereUuid($param);
            }
        }
    }
});
Route::get('media/{id}/{file}', [Media::class, 'file'])->whereUuid('id')->whereNumber('file')->middleware(PageKept::class);
Route::get('preview/{grant}', [Delivery::class, 'preview'])->whereUuid('grant')->middleware(['auth', SecondFactor::class]);
// Has a browser drop its copies of our files, among them an old embed loader.
Route::get('embed/v1/refresh', fn () => response()->noContent()->withHeaders(['Clear-Site-Data' => '"cache"', 'Cache-Control' => 'no-store']))->withoutMiddleware('web');
foreach (['p', 'embed/pages', 'embed/modules'] as $prefix) {
    Route::get($prefix.'/{id}', [Delivery::class, 'show'])->whereUuid('id')->withoutMiddleware('web')->middleware(PageKept::class);
}
Route::withoutMiddleware('web')->prefix('embed/promo/{id}')->whereUuid('id')->group(function () {
    Route::middleware(PromoKept::class)->group(function () {
        Route::get('state', [PromoDelivery::class, 'state']);
        Route::get('view', [PromoDelivery::class, 'view']);
        Route::get('feature', [PromoDelivery::class, 'features']);
        Route::get('winners', [PromoDelivery::class, 'winners']);
        Route::get('{kind}', [PromoDelivery::class, 'frame'])->whereIn('kind', ['widget', 'popup', 'own', 'notice']);
        Route::get('{kind}/{name}', [PromoDelivery::class, 'frame'])->whereIn('kind', ['notice'])->where('name', '[A-Za-z0-9_-]{1,60}');
    });
    Route::post('player', [PromoDelivery::class, 'mine']);
    Route::post('redeemed', [PromoDelivery::class, 'redeemed']);
    Route::post('tried', [PromoDelivery::class, 'tried']);
    Route::post('count', [PromoDelivery::class, 'count']);
});
Route::post('public/v1/forms/{id}/submissions', [Inbox::class, 'submit'])->whereUuid('id')->withoutMiddleware('web')->middleware('throttle:8,1,public-v1-forms-{id}-submissions-');

Route::withoutMiddleware('web')->prefix('public/v1')->group(function () {
    Route::get('brands/{id}/manifest', [PublicApi::class, 'manifest'])->whereUuid('id');
    Route::get('status/{id}', [PublicApi::class, 'status'])->whereUuid('id')->middleware(PageKept::class);
    Route::get('placements/{id}/actions', [PublicApi::class, 'actions'])->whereUuid('id');
    Route::post('events', [PublicApi::class, 'event'])->middleware('throttle:60,1,public-events-');
});
