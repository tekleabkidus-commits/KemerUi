<?php
namespace Tests\Feature;
use Illuminate\Support\Facades\{Storage,DB};
use Illuminate\Support\Str;
class PublishTest extends BrandTest{
protected function make($kind,$doc){
 return $this->url.'/'.$kind.'/'.$this->postJson($this->url.'/'.$kind,['document'=>$doc,'name'=>'Test'])->assertOk()->json('id');
}
protected function release($path,$extra=[],$action='publications'){
 $review=$this->getJson($path.'/impact')->assertOk()->json();
 $key=['Idempotency-Key'=>(string)Str::uuid()];
 $url=$path.'/'.$action;
 $id=$this->postJson($url,$extra+$review,$key)->assertStatus(202)->json('job_id');
 $this->postJson($url,$extra+$review,$key)->assertJsonPath('job_id',$id);
 $this->postJson($url,['different'=>1],$key)->assertConflict();
 return $this->getJson($this->url.'/jobs/'.$id)->assertOk()->json();
}
public function test_form_and_inbox(){
 Storage::fake();config(['cms.forms'=>true]);
 $doc=json_decode(file_get_contents(base_path('contracts/examples/forms/definition_draft.json')))->document;
 $f=$this->make('form-definitions',$doc);
 $this->assertEquals('published',$this->release($f)['status']);
 $url='/public/v1/forms/'.basename($f).'/submissions';
 $body=json_decode(file_get_contents(base_path('contracts/examples/forms/submission.json')),true);
 $body['form_revision_id']=$this->getJson($this->url.'/releases')->json('entries.'.basename($f).'.revision');
 $headers=['Idempotency-Key'=>$body['submission_id']];
 $this->postJson($url,['consent'=>false]+$body,$headers)->assertUnprocessable();
 $this->postJson($url,$body,$headers)->assertStatus(202);
 $this->postJson($url,$body,$headers)->assertStatus(202);
 $this->assertDatabaseCount('submissions',1);
 $this->getJson($this->url.'/submissions')->assertJsonCount(1);
 $other=\App\Models\User::factory()->create();
 $this->postJson($this->url.'/invitations',['email'=>$other->email,'role'=>'Editor'])->assertOk();
 $this->actingAs($other)->getJson($this->url.'/submissions')->assertForbidden();
 $this->postJson($f.'/publications')->assertForbidden();
}
public function test_manual_dataset(){
 Storage::fake();
 foreach(['agents','leaderboard','results'] as $kind){
 $d=json_decode(file_get_contents(base_path("contracts/examples/datasets/{$kind}_draft.json")))->content;
 $path=$this->make('datasets',$d);
 $this->assertEquals('published',$this->release($path)['status']);
 }
}
public function test_atomic_footer(){
 Storage::fake();
 $footer=json_decode(file_get_contents(base_path('contracts/examples/standard_footer_publish_input.json')));
 $f=$this->make('footers',$footer);
 $this->assertEquals('published',$this->release($f)['status']);
 $page=json_decode(file_get_contents(base_path('contracts/examples/page_shared_bindings.json')));
 $page->nodes=[$footer->nodes[0]];
 $page->footer=(object)['mode'=>'selected','footer_id'=>basename($f)];
 $p=$this->make('pages',$page);
 $first=$this->release($p);$this->assertEquals('published',$first['status']);
 $this->withoutVite()->get("/p/".basename($p))->assertOk()->assertSee("Synthetic standard footer");
 $this->get("/embed/pages/".basename($p))->assertOk();
 $page->nodes=[];
 $this->putJson($p.'/draft',['document'=>$page],['If-Match'=>'"v1"'])->assertOk();
 $this->assertEquals('failed',$this->release($p)['status']);
 $this->assertEquals($first['release'],DB::table('brands')->whereId($this->brand)->value('live'));
 $this->assertEquals('published',$this->release($f)['status']);
 $this->getJson($p.'/draft')->assertJsonPath('document.nodes',[]);
 $this->assertEquals('published',$this->release($p,['release_id'=>$first['release']],'rollbacks')['status']);
 $this->getJson($f.'/impact')->assertJsonCount(1,'affected');
}
}
