const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const file=process.argv[2]||'login.html';
const html=fs.readFileSync(file,'utf8');
const blocks=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)].map(x=>x[1]);
for(const js of blocks)new vm.Script(js);
const auth=blocks.find(x=>x.includes('signInWithPassword'));
const start=auth.indexOf(' function loginFailureText(');
const end=auth.indexOf("$('authLogout').onclick=async",start);
assert(start>0&&end>start);
const cases=[
 [{code:'invalid_credentials',status:400,message:'Invalid login credentials'},/\u0e2d\u0e35\u0e40\u0e21\u0e25.*\u0e25\u0e37\u0e21/],
 [{code:'email_not_confirmed',status:400,message:'PRIVATE'},/email_not_confirmed$/],
 [{code:'over_request_rate_limit',status:429,message:'PRIVATE'},/over_request_rate_limit$/],
 [{status:503,message:'PRIVATE'},/HTTP-503$/],
 [{name:'AuthRetryableFetchError',message:'PRIVATE'},/LOGIN-NETWORK$/],
 [{code:'<script>PRIVATE</script>',message:'PRIVATE'},/LOGIN-UNEXPECTED$/],
 [null,null],
];
(async()=>{for(const inSketchup of [false,true]){
 for(const [error,expected] of cases){
 const el={authEmail:{value:'  test@example.invalid '},authPassword:{value:'  whitespace retained  '},authPassword2:{}};
 const $=id=>el[id]??(el[id]={});
 let seen,gotSession,busyEvents=[];
 const sb={auth:{signInWithPassword:async args=>{seen=args;return {error,data:{session:'session-ok'}}},resetPasswordForEmail:async()=>({error:null})}};
 const ctx={$,sb,mode:'login',inSketchup,status:(id,msg,kind)=>{$(id).textContent=msg;$(id).kind=kind},busy:v=>busyEvents.push(v),afterAuth:async s=>{gotSession=s},RECOVERY_URL:'https://apcncdiy.com/'};
 vm.runInNewContext(auth.slice(start,end),ctx);
 await $('authSubmit').onclick();
 assert.equal(seen.email,'test@example.invalid');assert.equal(seen.password,'  whitespace retained  ');
 assert.deepEqual(busyEvents,[true,false]);
 if(error){assert.match($('authLoginStatus').textContent,expected);assert.doesNotMatch($('authLoginStatus').textContent,/PRIVATE/);assert.equal($('authLoginStatus').kind,'err');assert.equal(gotSession,undefined);}
 else {assert.equal(gotSession,'session-ok');assert.equal($('authLoginStatus').textContent,undefined);ctx.mode='forgot';await $('authSubmit').onclick();assert.equal($('authLoginStatus').kind,'ok');}
 }
}console.log('PASS: inline JS syntax; 14 login checks and 2 recovery checks (web and SketchUp harness)')})().catch(e=>{console.error(e);process.exitCode=1});
