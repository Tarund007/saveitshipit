const list=document.getElementById('list'),result=document.getElementById('result');
const checks=[
 ['Extension loaded',()=>chrome.runtime.getManifest().version==='0.4.3'],
 ['Worker responds and rejects non-popup requests',async()=>{
   const r=await chrome.runtime.sendMessage({type:'read',tabId:1});
   return r?.ok===false && r.error==='Request rejected or page inaccessible';
 }],
 ['Cleanup alarm registered',async()=>{
   for(let i=0;i<20;i++){
     if((await chrome.alarms.get('expiry'))?.periodInMinutes===0.5)return true;
     await new Promise(resolve=>setTimeout(resolve,100));
   }
   return false;
 }],
 ['Temporary storage writes and deletes test data',async()=>{
   const key='selftest:'+crypto.randomUUID(),s=chrome.storage.session;
   try{
     await s.set({[key]:true});
     if((await s.get(key))[key]!==true)return false;
   }finally{await s.remove(key)}
   return !(key in await s.get(key));
 }],
 ['Capture engine reads text and time and skips passwords',async()=>{
   const {capture}=await import('./dist/capture.js');
   const f=document.createElement('form');
   f.style.position='fixed'; f.style.left='-2000px';
   for(const type of ['text','time','password']){
     const l=document.createElement('label'),input=document.createElement('input');
     l.textContent='Example';input.type=type;input.value=type==='time'?'22:16':type==='text'?'Demo':'Excluded';
     l.append(input);f.append(l);
   }
   document.body.append(f);
   try{
     const r=await capture('manual',-1,f);
     return r.fields.length===2 && r.fields[1].value==='22:16' && r.fields[0].value==='Demo' && r.excluded===1;
   }finally{f.remove()}
 }]
];
async function run(){
 const button=document.getElementById('retry');
 button.disabled=true;list.replaceChildren();result.textContent='Running…';
 let passed=0;
 for(const [name,fn] of checks){
   const li=document.createElement('li');list.append(li);li.textContent=name;
   let timer;
   try{
     const timeout=new Promise(resolve=>{timer=setTimeout(()=>resolve(false),6000)});
     if(!await Promise.race([Promise.resolve().then(fn),timeout]))throw Error();
     li.textContent='PASS · '+name;passed++;
   }catch{li.textContent='FAIL · '+name}
   finally{clearTimeout(timer)}
 }
 result.textContent=passed+' of '+checks.length+' checks passed.';
 button.disabled=false;
}
document.getElementById('retry').onclick=run;
run();
