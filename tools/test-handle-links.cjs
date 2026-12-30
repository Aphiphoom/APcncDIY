const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..'),catalogue=JSON.parse(fs.readFileSync(path.join(root,'assets/handle-link-catalog.json'),'utf8')),script=fs.readFileSync(path.join(root,'admin-handle-links.js'),'utf8'),sql=fs.readFileSync(path.join(root,'supabase/handle_product_links_DEV.sql'),'utf8'),html=fs.readFileSync(path.join(root,'admin-handle-links.html'),'utf8').replace(/<script(?:\s[^>]*)?>[\s\S]*?<\/script>/gi,'').replace(/<link\b[^>]*>/gi,'');
const chrome=process.env.CHROME_BIN||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', temp=fs.mkdtempSync(path.join(os.tmpdir(),'apcp-handle-admin-'));
assert.equal(catalogue.items.length,47);assert.equal(new Set(catalogue.items.map(x=>x.id)).size,47);for(const item of catalogue.items)assert(sql.includes("'"+item.id+"'"));
assert.match(sql,/enable row level security/i);assert.match(sql,/for select to anon, authenticated using \(enabled and url is not null\)/);assert.match(sql,/for insert to authenticated with check \(\(select public\.ap_is_admin\(\)\)\)/);assert.match(sql,/for update to authenticated using \(\(select public\.ap_is_admin\(\)\)\)\s*with check \(\(select public\.ap_is_admin\(\)\)\)/);assert(!/grant .*delete/i.test(sql));assert(!/insert into public\.handle_product_links/i.test(sql));
for(const admin of [false,true]){
const bootstrap=`const admin=${admin},catalogue=${JSON.stringify(catalogue)},stats={query:0,fetch:0,save:[],checks:0},stored=new Map();
const ok=(condition,label)=>{if(!condition)throw new Error(label);stats.checks++},sleep=()=>new Promise(r=>setTimeout(r,10)),done=()=>{const p=document.createElement('pre');p.id='result';p.textContent=JSON.stringify(stats);document.body.append(p)};
window.fetch=async()=>{stats.fetch++;return{ok:true,json:async()=>catalogue}};
window.AuthClient={requireLogin:async()=>true,sb:{rpc:async(name)=>({data:name==='ap_is_admin'&&admin}),from(name){stats.query++;if(name!=='handle_product_links')throw Error(name);return{select:async()=>({data:[...stored.values()]}),upsert(row){stats.save.push(row);stored.set(row.sku,row);return{select(){return{single:async()=>({data:row})}}}}}}}};
`;
const exercise=`(async()=>{try{await sleep();const app=document.getElementById("app"),rows=[...document.querySelectorAll(".row")];
if(!admin){ok(app.hidden,"nonadmin hidden");ok(stats.fetch===0&&stats.query===0&&rows.length===0,"nonadmin never reads catalogue/data");done();return}
ok(!app.hidden&&rows.length===47,"47 rows loaded");const first=rows[0],input=first.querySelector("input[type=text]"),enabled=first.querySelector("input[type=checkbox]"),save=first.querySelector("button"),status=first.querySelector(".status");
ok(save.disabled&&input.value===""&&!enabled.checked,"blank disabled defaults");
const change=(v,e)=>{input.value=v;enabled.checked=e;input.dispatchEvent(new Event("input"));enabled.dispatchEvent(new Event("change"))};
for(const bad of ["javascript:alert(1)","http://seller.example/path","https://user:pass@seller.example/path","https://evil.example:65536","https://evil.example/space here","https://localhost","https://evil.example/<tag>"]){change(bad,true);save.click();await sleep();ok(stats.save.length===0,"reject "+bad)}
change("",true);save.click();await sleep();ok(stats.save.length===0,"enabled requires URL");
const good="https://merchant.example/product?aff=test";change(good,true);save.click();await sleep();ok(stats.save.length===1&&stats.save[0].url===good&&stats.save[0].enabled,"valid save");ok(save.disabled,"save verified and clean");
change(good,false);save.click();await sleep();ok(stats.save.length===2&&!stats.save[1].enabled&&stats.save[1].url===good,"disable retains link");
change("",false);save.click();await sleep();ok(stats.save.length===3&&stats.save[2].url===null&&!stats.save[2].enabled,"blank clears inactive link");
change(good,true);const search=document.getElementById("search");search.value=catalogue.items[1].id;search.dispatchEvent(new Event("input"));ok(rows.filter(x=>!x.hidden).length===1&&first.hidden,"exact SKU search");search.value="";search.dispatchEvent(new Event("input"));ok(input.value===good&&enabled.checked&&!save.disabled,"search preserves edits");done()
}catch(e){stats.error=e.message;done()}})();`;
const file=path.join(temp,'handle-'+admin+'.html');fs.writeFileSync(file,html.replace('</body>', '<script>'+bootstrap+'</script><script>'+script+'</script><script>'+exercise+'</script></body>'));
const result=cp.spawnSync(chrome,['--headless=new','--disable-gpu','--no-first-run','--disable-background-networking','--no-default-browser-check','--user-data-dir='+path.join(temp,'profile-'+admin),'--virtual-time-budget=5000','--dump-dom',pathToFileURL(file).href],{encoding:'utf8',timeout:25000,maxBuffer:4*1024*1024,windowsHide:true});assert.equal(result.status,0,result.stderr);const m=result.stdout.match(/<pre id="result">([^<]+)<\/pre>/);assert(m,result.stdout.slice(-1000));const summary=JSON.parse(m[1].replace(/&amp;/g,'&'));assert(!summary.error,summary.error);console.log('PASS admin='+admin+' checks='+summary.checks+' writes='+summary.save.length);
}
console.log('PASS static policy and exact SKU integrity; isolated Chromium profile: '+temp);
