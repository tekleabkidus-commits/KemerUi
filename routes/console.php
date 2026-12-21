<?php
use App\Models\User;
use Illuminate\Support\Facades\{Artisan,DB,Schedule};
use Illuminate\Support\Str;

Artisan::command('cms:owner {email} {workspace}',function(){
$email=strtolower($this->argument('email'));
$password=$this->secret('Password (minimum 14 characters)');
validator(compact('email','password'),['email'=>'required|email|unique:users','password'=>'required|string|min:14'])->validate();
DB::transaction(function()use($email,$password){
$user=User::create(['name'=>strstr($email,'@',true),'email'=>$email,'password'=>$password]);
DB::table('workspaces')->insert(['id'=>Str::uuid(),'name'=>$this->argument('workspace'),'owner'=>$user->id]);
});
$this->info('Workspace created');
});
Schedule::call(function(){
 foreach(DB::table('operations')->whereIn('status',['scheduled','queued'])->where(fn($q)=>$q->whereNull('due')->orWhere('due','<=',now()))->limit(100)->pluck('id') as $id)App\Activate::dispatch($id);
 foreach(DB::table('outbox')->whereNull('delivered_at')->limit(100)->pluck('release') as $id){
 Illuminate\Support\Facades\Cache::put('released:'.$id,true,3600);
 DB::table('outbox')->whereRelease($id)->update(['delivered_at'=>now()]);
 }
 DB::table('previews')->where('expires','<',now())->delete();
 DB::table('submissions')->where('expires','<',now())->delete();
})->everyMinute();
