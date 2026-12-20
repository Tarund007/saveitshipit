import {derive,random,open} from './vault.js';

const params=(header,slot)=>({
 name:'AES-GCM',iv:slot.iv,
 additionalData:new Uint8Array([...new TextEncoder().encode('saveitshipit/quick/1'),...header.salt,...slot.id])
});

async function authenticate(slot,credentials,signal){
 const assertion=await credentials.get({signal,publicKey:{
  challenge:random(32),timeout:60000,userVerification:'required',
  allowCredentials:[{type:'public-key',id:slot.id,transports:['internal']}],
  extensions:{prf:{eval:{first:slot.seed}}}
 }});
 const flags=new Uint8Array(assertion.response.authenticatorData)[32];
 const result=assertion.getClientExtensionResults().prf?.results?.first;
 if((flags&5)!==5||String(new Uint8Array(assertion.rawId))!==String(slot.id)||result?.byteLength!==32)
  throw Error('Verified PRF unavailable');
 const raw=new Uint8Array(result);
 try{return await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['wrapKey','unwrapKey'])}
 finally{raw.fill(0)}
}

async function recover(header,slot,wrapper){
 const key=await crypto.subtle.unwrapKey('raw',slot.wrapped,wrapper,params(header,slot),'AES-GCM',false,['encrypt','decrypt']);
 if(await open(key,'header',header)!=='ready')throw Error('Invalid vault');
 return key;
}

export async function enroll(header,password,signal,credentials=navigator.credentials){
 const credential=await credentials.create({signal,publicKey:{
  rp:{name:'saveitshipit'},challenge:random(32),timeout:60000,
  user:{id:random(32),name:'Local vault',displayName:'saveitshipit vault'},
  pubKeyCredParams:[-7,-257].map(alg=>({type:'public-key',alg})),
  authenticatorSelection:{authenticatorAttachment:'platform',userVerification:'required',residentKey:'preferred'},
  extensions:{prf:{}},attestation:'none'
 }});
 if(!credential.getClientExtensionResults().prf?.enabled)throw Error('PRF unsupported');
 const slot={version:1,id:new Uint8Array(credential.rawId),seed:random(32),iv:random(12)};
 const wrapper=await authenticate(slot,credentials,signal);
 const temporary=await derive(password,header.salt,true);
 slot.wrapped=await crypto.subtle.wrapKey('raw',temporary,wrapper,params(header,slot));
 await recover(header,slot,wrapper);
 return slot;
}

export async function quickKey(header,signal,credentials=navigator.credentials){
 const slot=header.quick;
 if(slot?.version!==1)throw Error('Unavailable');
 return recover(header,slot,await authenticate(slot,credentials,signal));
}
