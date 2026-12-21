<?php
namespace App;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Http\Request;
class Documents{
const KINDS=['pages','modules','footers','templates','settings','destinations','datasets','form-definitions'];
public static function find($brand,$kind,$id=null){
 abort_unless(in_array($kind,self::KINDS),404);
 $q=DB::table('documents')->whereBrand($brand)->whereKind($kind);
 if($id!==null){abort_unless(Str::isUuid($id),404);$q->whereId($id);}
 else abort_unless(in_array($kind,['settings','destinations']),404);
 $doc=$q->first();abort_unless($doc,404);
 return self::decode($doc);
}
public static function decode($doc){
 $doc->document=json_decode($doc->document);$doc->etag='"v'.$doc->version.'"';return $doc;
}
public function index($brand,$kind){
 Scope::check($brand);
 $q=DB::table('documents')->whereBrand($brand)->whereKind($kind)->orderByDesc('updated_at')->orderBy('id');
 return $q->get()->map(fn($d)=>self::decode($d));
}
public function read($brand,$kind,$id=null){
 Scope::check($brand);$d=self::find($brand,$kind,$id);
 return response()->json($d)->header('ETag',$d->etag);
}
public function write(Request $r,$brand,$kind,$id=null){
 Scope::check($brand,in_array($kind,['settings','destinations'])?'admin':'edit');
 $create=$r->isMethod('post');
 abort_if($create&&in_array($kind,['settings','destinations']),405);
 $r->validate(['name'=>($create?'required':'sometimes').'|string|max:120','slug'=>'nullable|alpha_dash:ascii|max:120']);
 abort_if(strlen($r->getContent())>2000000,413);
 $body=json_decode($r->getContent());
 $doc=$body->document??null;
 if(!$create){
 $old=self::find($brand,$kind,$id);$id=$old->id;
 abort_if($old->etag!==$r->header('If-Match'),412,'Draft changed. Save a copy or reload.');
 if($kind==='datasets')abort_if($old->document->kind!==($doc->kind??null),422,'Cannot change dataset type.');
 }
 Contract::check($kind,$doc,$brand);
 $version=$create?1:$old->version+1;
 $values=['document'=>json_encode($doc,JSON_THROW_ON_ERROR),'name'=>$r->name??$old->name,'version'=>$version,'slug'=>$r->slug?:null,'updated_at'=>now()];
 if($values['slug'])abort_if(DB::table('documents')->whereBrand($brand)->whereKind($kind)->whereSlug($values['slug'])->when($id,fn($q)=>$q->where('id','!=',$id))->exists(),409,'Slug already taken.');
 if($create){
 $id=(string)Str::uuid();DB::table('documents')->insert(compact('id','brand','kind')+$values);
 }else abort_unless(DB::table('documents')->whereBrand($brand)->whereId($id)->whereVersion($old->version)->update($values),412,'Concurrent save.');
 Scope::audit($brand,'save '.$kind,$id,$version);
 return $this->read($brand,$kind,$id);
}
}
