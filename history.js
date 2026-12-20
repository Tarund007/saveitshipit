export function describe(copy){
 const {origin,savedAt,userAttested,snapshot}=copy;
 const date=new Date(savedAt);
 const status=snapshot.status==='preview'?'Preview':userAttested?'Success reported by you':'Attempt · delivery unknown';
 const time=Number.isFinite(+date)?date.toLocaleString():'Date unknown';
 const fields=snapshot.fields.map(({label,value})=>[label.trim().replace(/:$/,''),value]);
 const index=[origin,time,status,...fields.flat()].join(' ').toLowerCase();
 return {origin,time,status,fields,index,kind:snapshot.status};
}
export function matches(item,query){
 return query.trim().toLowerCase().split(/\s+/).every(word=>item.index.includes(word));
}
