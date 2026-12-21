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
