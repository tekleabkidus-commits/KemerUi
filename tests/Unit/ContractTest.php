<?php
namespace Tests\Unit;
use App\Contract;
class ContractTest extends \Tests\TestCase{
public function test_registry(){
 foreach(glob(base_path('contracts/examples/modules/M*.json')) as $file){
 $node=json_decode(file_get_contents($file));
 Contract::schema('module',$node);
 $node->variant='invalid';
 try{Contract::schema('module',$node);$this->fail($file);}catch(\Symfony\Component\HttpKernel\Exception\HttpException $e){$this->assertSame(422,$e->getStatusCode());}
 }
}
}
