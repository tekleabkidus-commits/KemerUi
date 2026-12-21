import {type Data} from './model'
export function Page({snapshot,lang,selected,select}:Data){
 return <div>{snapshot.document.nodes.map((n:Data)=><button key={n.id} onClick={()=>select(n.id)}>{n.type_key||n.kind}</button>)}</div>
}
