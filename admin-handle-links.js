(()=>{"use strict";
const $=id=>document.getElementById(id), el=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
const state={items:[],stored:new Map(),rows:new Map()};
const errors={url:'กรอกลิงก์ HTTPS ของหน้าสินค้าที่ถูกต้อง',empty:'ต้องใส่ลิงก์ก่อนเปิดใช้งาน'};
function validUrl(value){
 const raw=String(value||'').trim();if(!raw)return null;
 if(raw.length>2048||/[^\x20-\x7e]/.test(raw)||/[<>\x22\x27]/.test(raw)||/[\s\\\x00-\x1f\x7f]/.test(raw)||!raw.startsWith('https://'))throw Error(errors.url);
 let u;try{u=new URL(raw)}catch(_){throw Error(errors.url)}
 const authority=raw.slice(8).split(/[/?#]/,1)[0];
 if(u.protocol!=='https:'||u.username||u.password||authority.includes('@')||/\.(?:localhost|local|internal)$/i.test(u.hostname)||
 !/^(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}(?::443)?$/.test(authority))throw Error(errors.url);
 return raw;
}
function filter(){
 const q=$('search').value.trim().toLowerCase();let n=0;
 for(const {node,item} of state.rows.values()){const shown=!q||[item.id,item.series,item.label,item.variant,item.color].join(' ').toLowerCase().includes(q);node.hidden=!shown;node.style.display=shown?'':'none';if(shown)n++}
 $('count').textContent=n+' / '+state.items.length+' รายการ';
}
function row(item){
 const node=el('section');node.className='row';
 const identity=el('div');identity.className='identity';const thumb=el('img');thumb.className='handle-thumb';thumb.alt=item.label||item.id;thumb.width=88;thumb.height=72;thumb.loading='lazy';thumb.decoding='async';thumb.src='assets/handle-link-images/'+encodeURIComponent(item.id)+'.webp';thumb.onerror=()=>{thumb.hidden=true};const identityText=el('div');identityText.className='identity-text';identityText.append(el('strong',item.label||item.series),el('div',item.series+' · '+item.color));identity.append(thumb,identityText);
 const sku=el('div',item.id);sku.className='sku';identityText.append(sku);
 const current=state.stored.get(item.id)||{url:null,enabled:false}, input=el('input');input.type='text';input.inputMode='url';input.placeholder='https://…';input.maxLength=2048;input.value=current.url||'';input.setAttribute('aria-label','URL '+item.id);
 const label=el('label'),enabled=el('input');enabled.type='checkbox';enabled.checked=current.enabled===true;label.append(enabled,el('span','แสดง'));
 const save=el('button','บันทึก'),status=el('div','');status.className='status';status.setAttribute('role','status');
 const initial=()=>state.stored.get(item.id)||{url:null,enabled:false};
 function dirty(){const a=initial();save.disabled=(input.value.trim()===(a.url||'')&&enabled.checked===(a.enabled===true))}
 input.oninput=dirty;enabled.onchange=dirty;dirty();
 save.onclick=async()=>{
  const checked=enabled.checked;let url;
  try{url=validUrl(input.value);if(checked&&!url)throw Error(errors.empty)}catch(e){status.textContent=e.message;return}
  save.disabled=input.disabled=enabled.disabled=true;status.textContent='กำลังบันทึก...';
  try{
   const requested={sku:item.id,url,enabled:checked},r=await AuthClient.sb.from('handle_product_links').upsert(requested,{onConflict:'sku'}).select('sku,url,enabled').single();
   if(r.error||!r.data||r.data.sku!==item.id||r.data.url!==url||r.data.enabled!==checked)throw Error('บันทึกไม่สำเร็จ กรุณาลองใหม่');
   state.stored.set(item.id,r.data);input.value=r.data.url||'';enabled.checked=r.data.enabled;status.textContent='บันทึกแล้ว';
  }catch(e){status.textContent=e.message||'บันทึกไม่สำเร็จ'}finally{input.disabled=enabled.disabled=false;dirty()}
 };
 node.append(identity,input,label,save,status);state.rows.set(item.id,{node,item});
 return node;
}
async function init(){
 try{
  if(!await AuthClient.requireLogin())return;
  const role=await AuthClient.sb.rpc('ap_is_admin');if(role.error||role.data!==true)throw Error('ไม่มีสิทธิ์ Admin');
  const [res,links]=await Promise.all([fetch('assets/handle-link-catalog.json',{cache:'no-store'}),AuthClient.sb.from('handle_product_links').select('sku,url,enabled')]);
  if(!res.ok||links.error)throw Error('ไม่สามารถโหลดข้อมูลลิงก์สินค้าได้');
  const catalogue=await res.json();if(!Array.isArray(catalogue.items)||catalogue.items.length!==47||new Set(catalogue.items.map(x=>x.id)).size!==47)throw Error('ไม่สามารถโหลดแค็ตตาล็อกมือจับได้');
  state.items=catalogue.items;for(const x of links.data||[])state.stored.set(x.sku,x);
  $('rows').replaceChildren(...state.items.map(row));$('app').hidden=false;$('status').textContent='พร้อมใช้งาน · แค็ตตาล็อก '+catalogue.catalog_version;$('search').oninput=filter;filter();
 }catch(e){$('app').hidden=true;$('status').textContent=e.message||'ไม่สามารถโหลดข้อมูลได้'}
}
init();
})();
