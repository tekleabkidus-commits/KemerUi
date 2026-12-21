<?php
namespace App;
use Illuminate\Support\Facades\{DB,Storage};
use Illuminate\Support\Str;
use Illuminate\Http\Request;
class Media{
public function index($brand){
 Scope::check($brand);
 return DB::table('media')->whereBrand($brand)->where('state','<>','archived')->latest()->get()->each(function($m){$m->variants=json_decode($m->variants);});
}
public function upload(Request $r,$brand){
 Scope::check($brand,'edit');
 $r->validate(['file'=>'required|file|max:102400']);
 $f=$r->file('file');$ext=strtolower($f->getClientOriginalExtension());$bytes=$f->getSize();
 $mime=$f->getMimeType();
 $valid=match($ext){
 'svg'=>$bytes<=262144&&$mime==='image/svg+xml',
 'vtt'=>$bytes<=1048576&&in_array($mime,['text/plain','text/vtt']),
 'mp4'=>$mime==='video/mp4',
 'png','webp','avif','jpg','jpeg'=>$bytes<=10485760&&$mime==='image/'.($ext==='jpg'?'jpeg':$ext)&&($dim=@getimagesize($f->path()))&&$dim[0]*$dim[1]<=40000000,
 default=>false};
 abort_unless($valid,422,'Check file format, size and dimensions.');
 $id=(string)Str::uuid();
 abort_unless(Storage::putFileAs("originals",$f,$id),503);
 DB::table('media')->insert(compact('id','brand','mime','bytes')+['state'=>'processing','name'=>$f->getClientOriginalName()]);
 Scope::audit($brand,'upload',$id);
 ProcessMedia::dispatch($id);
 return ['id'=>$id];
}
public function change(Request $r,$brand,$id){
 Scope::check($brand,'edit');
 $q=DB::table('media')->whereBrand($brand)->whereId($id);
 if($r->is('*/retry')){
 abort_unless($q->whereState('failed')->update(['state'=>'processing']),409);
 ProcessMedia::dispatch($id);
 }else{
 abort_if(DB::table('documents')->whereBrand($brand)->whereRaw('document::text like ?',["%$id%"])->exists()||DB::table('releases')->whereBrand($brand)->whereRaw('manifest::text like ?',["%$id%"])->exists(),409,'Still referenced by drafts or releases.');
 abort_unless($q->whereIn('state',['failed','ready'])->update(['state'=>'archived']),409);
 }
 Scope::audit($brand,'media state',$id);return response()->noContent();
}
public function file($id,$file){
 $m=DB::table('media')->whereId($id)->whereState('ready')->first();
 abort_unless($m,404);
 $v=collect(json_decode($m->variants))->firstWhere('file',$file);
 abort_unless($v,404);
 $published=DB::table('releases')->whereBrand($m->brand)->whereRaw('manifest::text like ?',["%$id%"])->exists();
 if(!$published){abort_unless(auth()->check(),404);Scope::check($m->brand);}
 return Storage::response("variants/$id/$file",null,['Content-Type'=>$v->type,'X-Content-Type-Options'=>'nosniff','Cache-Control'=>$published?'public, max-age=31536000, immutable':'private, no-store']);
}
}
