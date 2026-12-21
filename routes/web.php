<?php
use Illuminate\Support\Facades\{Route,DB};
use App\{Studio,Scope,Media,Documents,Publishing,Delivery,Inbox};
Route::view('/', 'admin');
Route::view('/admin/reset/{token}','admin')->name('password.reset');
Route::view('/admin/{path?}','admin')->where('path','.*')->name('login');
Route::prefix('api/v1')->group(function(){
 Route::post('session',[Studio::class,'login'])->middleware('throttle:6,1');
 Route::post('recovery',[Studio::class,'reset'])->middleware('throttle:4,1');
 Route::middleware('auth')->group(function(){
 Route::get('session',[Studio::class,'session']);
 Route::delete('session',[Studio::class,'logout']);
 Route::get('brands',fn()=>Scope::brands(auth()->id())->get());
 Route::post('brands',[Studio::class,'create']);
 Route::prefix('brands/{brand}')->whereUuid('brand')->group(function(){
 Route::get('members',[Studio::class,'staff']);
 Route::post('invitations',[Studio::class,'staff'])->middleware('throttle:10,1');
 Route::delete('members/{staff}',[Studio::class,'staff'])->whereNumber('staff');
 Route::put('origins',[Studio::class,'origins']);
 Route::get('audit-events',function($brand){Scope::check($brand,'admin');return DB::table('audit')->whereBrand($brand)->latest('id')->limit(100)->get();});
 // brand routes
Route::get('submissions',[Inbox::class,'index']);
Route::get('releases',[Publishing::class,'history']);
 Route::get('jobs/{id}',[Publishing::class,'job'])->whereUuid('id');
 Route::post('jobs/{id}/cancel',[Publishing::class,'cancel'])->whereUuid('id');
 Route::post('releases/rollbacks',[Publishing::class,'rollback']);
 Route::get('{kind}/{id}/impact',[Publishing::class,'impact'])->whereIn('kind',Documents::KINDS)->whereUuid('id');
 Route::post('{kind}/{id}/previews',[Publishing::class,'preview'])->whereIn('kind',Documents::KINDS)->whereUuid('id');
 Route::delete('previews/{grant}',[Publishing::class,'revoke'])->whereUuid('grant');
 Route::post('{kind}/{id}/{action}',[Publishing::class,'submit'])->whereIn('kind',Documents::KINDS)->whereUuid('id')->whereIn('action',['archive','publications','rollbacks']);
Route::get('{kind}',[Documents::class,'index'])->whereIn('kind',array_diff(Documents::KINDS,['destinations','settings']));
 Route::post('{kind}',[Documents::class,'write'])->whereIn('kind',Documents::KINDS);
Route::get('destinations',fn($brand)=>(new Documents)->read($brand,'destinations')); Route::put('destinations',fn($brand)=>(new Documents)->write(request(),$brand,'destinations'));
 foreach(['{kind}/{id}/draft','{kind}/draft'] as $path){
 Route::get($path,[Documents::class,'read'])->whereIn('kind',Documents::KINDS);
 Route::put($path,[Documents::class,'write'])->whereIn('kind',Documents::KINDS);
 }
 Route::get("media",[Media::class,"index"]);Route::post("media/uploads",[Media::class,"upload"]);Route::post("media/{id}/{action}",[Media::class,"change"])->whereUuid("id")->whereIn("action",["retry","archive"]);
 });
 });
});
Route::get("media/{id}/{file}",[Media::class,"file"])->whereUuid("id")->whereNumber("file");
Route::get('preview/{grant}',[Delivery::class,'preview'])->whereUuid('grant')->middleware('auth');
foreach(['p','embed/pages','embed/modules'] as $prefix)Route::get($prefix.'/{id}',[Delivery::class,'show'])->whereUuid('id')->withoutMiddleware('web');
Route::post('public/v1/forms/{id}/submissions',[Inbox::class,'submit'])->whereUuid('id')->withoutMiddleware('web')->middleware('throttle:8,1');
