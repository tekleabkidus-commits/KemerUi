import {useState,useRef,useEffect,type CSSProperties,type ReactNode} from 'react'
import type {Data} from './model'
import './public.css'
const icons:Data={star:'★',arrow:'→',home:'⌂',help:'?',phone:'☎',mail:'✉',heart:'♥',shield:'◈',gift:'✦',check:'✓'}
const shown=(x:Data,now:number)=>(!x.starts_at||Date.parse(x.starts_at)<=now)&&(!x.ends_at||Date.parse(x.ends_at)>now)
function style(v:Data={}):CSSProperties{
 const p=v.padding
 return {color:v.text_color,backgroundColor:v.background_color,borderColor:v.border_color,fontSize:v.font_size,fontWeight:v.font_weight,lineHeight:v.line_height,maxWidth:v.max_width,minHeight:v.min_height,gap:v.gap,padding:typeof p==='object'&&p?[p.top,p.right,p.bottom,p.left].join('px ')+'px':p,borderRadius:({none:0,small:4,medium:10,large:20,pill:50} as Data)[v.radius],textAlign:v.alignment==='stretch'?undefined:v.alignment,'--primary':v.accent_color,'--space':v.density==='compact'?'8px':v.density==='spacious'?'26px':undefined,'--gap':v.gap!=null?v.gap+'px':undefined} as CSSProperties
}
function Carousel({items,render,c,t}:Data){
 const [id,set]=useState(''),[pause,stop]=useState(false),start=useRef(0)
 const i=Math.max(0,items.findIndex((x:Data)=>x.id===id))
 function go(delta:number){if(items.length)set(items[(i+delta+items.length)%items.length].id)}
 useEffect(()=>{if(c.autoplay&&!pause&&!matchMedia('(prefers-reduced-motion: reduce)').matches){let timer=setTimeout(()=>go(1),c.interval_ms);return()=>clearTimeout(timer)}},[id,pause,c.autoplay,c.interval_ms,items.length])
 if(!items.length)return null
 return <div aria-roledescription="carousel" onTouchStart={e=>start.current=e.touches[0].clientX} onTouchEnd={e=>{let dx=start.current-e.changedTouches[0].clientX;if(Math.abs(dx)>40)go(Math.sign(dx))}} onKeyDown={e=>{if(e.key==='ArrowRight')go(1);if(e.key==='ArrowLeft')go(-1)}} onFocus={()=>stop(true)}>
 <div key={items[i].id} className={c.transition} style={{animationDuration:c.transition_ms+'ms'}}>{render(items[i])}</div>
 <div className="row"><button aria-label={t('Previous','ቀዳሚ')} onClick={()=>go(-1)}>‹</button>{c.show_dots?items.map((x:Data,j:number)=><button aria-current={i===j} key={x.id} onClick={()=>set(x.id)}>{j+1}</button>):<span>{i+1} / {items.length}</span>}<button aria-label={t('Next','ቀጣይ')} onClick={()=>go(1)}>›</button>{c.autoplay&&<button onClick={()=>stop(!pause)}>{pause?t('Play','አጫውት'):t('Pause','አቁም')}</button>}</div></div>
}
export function Page({snapshot,lang,selected,select}:Data){
 const root=useRef<HTMLDivElement>(null),[width,size]=useState(390),[now,time]=useState(Date.now)
 useEffect(()=>{const r=new ResizeObserver(([entry])=>size(entry.contentRect.width));r.observe(root.current!);let timer=setInterval(()=>time(Date.now()),1000);return()=>{r.disconnect();clearInterval(timer)}},[])
 const {settings={},document:d}=snapshot,theme=settings.theme||{},p=theme.colors||{}
 const locale=d.locales?.includes(lang)||!d.locales?lang:d.default_locale
 const css={'--surface':p.surface,'--primary':p.primary,'--on':p.on_primary,'--line':p.border,'--alt':p.surface_alt,backgroundColor:d.settings?.background_color||p.background,color:p.text,fontFamily:theme.font_family?.join(','),maxWidth:d.settings?.max_width||theme.max_content_width_px,...style(d.settings?.theme_overrides)}
 const ctx={snapshot,lang:locale,selected,select,now,width,band:width<768?'mobile':width<1024?'tablet':'desktop',fallback:d.settings?.locale_fallback?.enabled?d.default_locale:null}
 const render=(n:Data)=><Block key={n.id} n={n} ctx={ctx}/>
 return <div ref={root} style={css} className="cms" lang={locale}>{(d.nodes||[d]).map(render)}{snapshot.footer&&<footer>{snapshot.footer.nodes.map(render)}</footer>}</div>
}
function Block({n,ctx}:Data){
 const {snapshot:s,lang,now,select,selected,band,fallback}=ctx
 const [active,set]=useState(''),[dismiss,hide]=useState(false)
 const dialog=useRef<HTMLDialogElement>(null)
 const v=n.variant,c=n.content||{},r=n.responsive?.[band]||{},vis=n.visibility||{},key=n.type_key||n.kind
 const t=(en:string,am:string)=>lang==='am'?am:en
 const l=(o:any)=>typeof o==='string'?o:o?.[lang]??o?.[fallback]??''
 const find=(id:string)=>[...n.actions||[],...s.actions||[]].find(a=>a.id===id)
 const link=(id:string,title?:ReactNode,treatment='primary')=>{
 const a=find(id)
 if(!a?.payload?.url?.startsWith('https://'))return select&&id?<small>{id} · Unresolved</small>:null
 return <a className={treatment} href={a.payload.url} target={a.target==='new_tab'?'_blank':'_top'} rel="noopener noreferrer" onClick={e=>{if(select)e.preventDefault()}}>{title||l(a.label)}</a>
 }
 function rich(o:any):ReactNode{
 if(!o)return null
 const body=o.children?.map((i:any,j:number)=><span key={j}>{rich(i)}</span>)
 switch(o.type){
 case 'text':return o.text
 case 'paragraph':return <p>{body}</p>
 case 'heading':return <h3>{body}</h3>
 case 'strong':return <strong>{body}</strong>
 case 'emphasis':return <em>{body}</em>
 case 'link':return link(o.action||o.action_ref,body)
 default:return body
 }
 }
 function src(o:Data){const list=s.media?.[o?.asset_id];return list?.length?'/media/'+o.asset_id+'/'+list.at(-1).file:undefined}
 function image(o:Data,mobile?:Data){
 if(mobile&&band==='mobile')o=mobile
 if(!o)return null
 const variants=s.media?.[o.asset_id],f=r.crop_position||o.focal_point||{x:.5,y:.5},ratio=r.image_ratio||o.ratio
 if(!variants?.length)return select?<small>Choose ready media</small>:null
 return <img loading="lazy" src={src(o)} width={variants[0].width} height={variants[0].height} srcSet={variants.map((a:Data)=>'/media/'+o.asset_id+'/'+a.file+' '+a.width+'w').join(',')} sizes={ctx.width+'px'} alt={o.decorative?'':l(o.alt)} style={{aspectRatio:ratio?.replace(':','/'),objectFit:o.fit||'cover',objectPosition:f.x*100+'% '+f.y*100+'%'}}/>
 }
 const icon=(a:Data)=>a?.icon&&<span className="symbol" style={{fontSize:n.style?.icon_size}}>{a.icon.media?image(a.icon.media):icons[a.icon.key]}</span>
 const buttons=(a:Data[]=[])=>!!a.length&&<div className="row">{a.map(x=><span key={x.id}>{link(x.action,l(x.label),x.treatment)}</span>)}</div>
 const heading=(a:any)=>l(a)?<h2>{l(a)}</h2>:null
 const collection=(a:Data[],render:(x:Data,i:number)=>ReactNode)=>['carousel','cards_carousel'].includes(v)?<Carousel items={a} render={render} c={c} t={t}/>:<div className="collection">{a.map((x,i)=><div key={x.id||i} className="tile">{render(x,i)}</div>)}</div>
 const items=(c.items||[]).filter((x:Data)=>shown(x,now))
 const children=(ids?:string[])=> (n.children||[]).filter((a:Data)=>!ids||ids.includes(a.id)).map((a:Data)=><Block key={a.id} n={a} ctx={ctx}/>)
 const banner=(x:Data)=><div className="banner">{v!=='text_only'&&image(x.image,x.mobile_image)}<div style={v==='image_overlay'?{background:'rgba(0,0,0,'+x.overlay_opacity+')'}:{}}>{l(x.badge)}{v!=='image_only'&&<>{heading(x.headline)}<p>{l(x.body)}</p></>}{buttons(x.buttons)}</div></div>
 const storageKey=[s.revision,n.id].join('.')
 const columns=r.stacking==='vertical'?1:r.columns||n.layout?.columns||(band==='mobile'?c.mobile_columns||1:c.desktop_columns||3)
 if(dismiss||vis.enabled===false||!shown(vis,now)||r.visible===false||vis.devices&&!vis.devices.includes(band)||vis.locales&&!vis.locales.includes(lang))return null
 function content():ReactNode{
 switch(key){
 case 'shared_module':{const mod=s.shared?.[n.id]||s.shared?.[n.shared_module_id];return mod?<Block n={mod} ctx={{...ctx,select:undefined}}/>:select?'Publish the shared module first':null}
 case 'spacer':return <div style={{height:band==='mobile'?n.layout?.mobile_height??n.layout?.height:n.layout?.height}}/>
 case 'divider':return <hr/>
 case 'section':case 'group':case 'columns':case 'row':return <div className="structure">{children()}</div>
 case 'hero':return banner(c)
 case 'banner_slider':return <Carousel items={(c.slides||[]).filter((x:Data)=>shown(x,now))} c={c} render={banner} t={t}/>
 case 'icon_navigation':case 'promotion_collection':case 'game_showcase':return <>{heading(c.heading)}{collection(items,x=><>{icon(x)}{image(x.image)}<small>{l(x.badge)}</small><p>{l(x.provider)||l(x.summary)}</p>{link(x.action,l(x.title)||l(x.label),x.highlight?'primary':'soft')}</>)}{link(c.show_all_action)}</>
 case 'tournament_showcase':return shown(c,now)&&<>{image(c.image)}{heading(c.title)}<p>{l(c.description)}</p>{collection(c.prizes||[],x=><>{l(x.label)} <strong>{x.amount} {x.currency}</strong></>)}{link(c.action)}{rich(l(c.terms))}</>
 case 'payment_actions':return <>{heading(c.heading)}{collection(c.actions_list||[],x=><>{icon(x)}{link(x.action,l(x.label),x.emphasis)}{x.guide_module_id&&<a href={'#'+x.guide_module_id}>{t('Guide','መመሪያ')}</a>}</>)}{l(c.supporting_text)}</>
 case 'step_guide':return <>{heading(c.title)}{l(c.intro)}<ol>{c.steps?.map((x:Data)=><li key={x.id}><h3>{l(x.title)}</h3>{image(x.image)}{rich(l(x.body))}{link(x.action)}</li>)}</ol>{buttons(c.buttons)}</>
 case 'faq':return <>{heading(c.heading)}{items.map((x:Data)=><details key={x.id} name={v==='single_open'?n.id:undefined} open={c.initially_open_ids?.includes(x.id)||undefined}><summary>{v==='grouped'&&l(x.group)} {l(x.question)}</summary>{rich(l(x.answer))}</details>)}</>
 case 'rich_text':return <>{icon(c)}{heading(c.heading)}{rich(l(c.body))}</>
 // additional families
 }
 }
 return <section id={n.id} tabIndex={-1} className={[key,v,n.id===selected?'chosen':''].join(' ')} style={{...style(n.layout),...style({...n.style,...r}),'--columns':columns} as CSSProperties} onClick={e=>{if(select){e.stopPropagation();select(n.id)}}}>{content()}</section>
}
