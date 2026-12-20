const localTime=new Intl.DateTimeFormat(undefined,{year:'numeric',month:'numeric',day:'numeric',hour:'numeric',minute:'2-digit',second:'2-digit'});
export function describe(copy){
 const {origin,savedAt,userAttested,snapshot}=copy;
 const date=new Date(savedAt);
 const status=snapshot.status==='preview'?'Preview':userAttested?'Success reported by you':'Attempt · delivery unknown';
 const time=Number.isFinite(+date)?localTime.format(date):'Date unknown';
 const fields=snapshot.fields.map(({label,value})=>[label.trim().replace(/:$/,''),value]);
 const files=copy.attachments??(copy.attachment?[copy.attachment]:[]);
 const index=[origin,time,status,...fields.flat(),...files.map(f=>f.name)].join(' ').toLowerCase();
 return {origin,time,status,fields,index,fileCount:files.length,kind:snapshot.status};
}
export function matches(item,query){
 return query.trim().toLowerCase().split(/\s+/).every(word=>item.index.includes(word));
}

export function payloadSize(box){
 const files=box.files??(box.pdf?[box.pdf]:[]);
 const bytes=part=>part.data.byteLength+part.iv.byteLength;
 return bytes(box)+(box.wrapped?.byteLength??0)+files.reduce((n,file)=>n+bytes(file),0);
}
export function formatSize(bytes){
 if(bytes<1024)return bytes+' B';
 if(bytes<1048576)return (bytes/1024).toFixed(1)+' KiB';
 return (bytes/1048576).toFixed(1)+' MiB';
}
export function pageOf(entries,query,kind,order,requested){
 const terms=query.trim().toLowerCase().split(/\s+/);
 const selected=entries.filter(({item})=>(kind==='all'||item.kind===kind)&&terms.every(word=>item.index.includes(word)));
 if(order==='largest')selected.sort((a,b)=>b.size-a.size);
 const pages=Math.ceil(selected.length/20);
 const page=Math.max(0,Math.min(requested,pages-1));
 return {page,pages,total:selected.length,rows:selected.slice(page*20,page*20+20)};
}
