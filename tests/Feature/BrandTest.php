<?php
namespace Tests\Feature;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
class BrandTest extends \Tests\TestCase{
use RefreshDatabase;
protected $owner,$brand,$url;
protected function setUp():void{
 parent::setUp();
 $this->owner=User::factory()->create();
 $this->brand=$this->brandFor($this->owner);
 $this->url='/api/v1/brands/'.$this->brand;
}
protected function brandFor($u){
 $w=Str::uuid()->toString();
 DB::table('workspaces')->insert(['id'=>$w,'owner'=>$u->id,'name'=>'Test']);
 return $this->actingAs($u)->postJson('/api/v1/brands',['name'=>'Test','workspace'=>$w])->assertOk()->json('id');
}
public function test_scopes(){
 $other=$this->brandFor(User::factory()->create());
 foreach(['Editor','Viewer','Administrator','Publisher'] as $role){
 $u=User::factory()->create();
 $this->actingAs($this->owner)->postJson($this->url.'/invitations',['email'=>$u->email,'role'=>$role])->assertOk();
 $this->actingAs($u)->getJson('/api/v1/session')->assertJsonCount(1,'brands')->assertJsonPath('brands.0.role',$role);
 $this->getJson('/api/v1/brands/'.$other.'/members')->assertNotFound();
 $this->getJson($this->url.'/members')->assertStatus($role==='Administrator'?200:403);
 $this->postJson($this->url.'/invitations',['email'=>$u->email,'role'=>'Administrator'])->assertForbidden();
 $this->actingAs($this->owner)->deleteJson($this->url.'/members/'.$u->id)->assertNoContent();
 $this->actingAs($u)->getJson('/api/v1/brands')->assertExactJson([]);
 }
 $this->actingAs($this->owner)->deleteJson($this->url.'/members/'.$this->owner->id)->assertForbidden();
}
}
