(function(root){"use strict";
const TABLE="golf_accuracy_bet_state";
const copy=x=>JSON.parse(JSON.stringify(x));
const clean=x=>({store:x?.store&&typeof x.store==="object"&&!Array.isArray(x.store)?x.store:{},models:x?.models&&typeof x.models==="object"&&!Array.isArray(x.models)?x.models:{}});
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function decide(local,remote,preview){
 if(local?.dirty){if((remote?.revision??null)!==(local.revision??null))return {mode:"conflict",payload:clean(local.payload),revision:local.revision??null};return {mode:"upload",payload:clean(local.payload),revision:local.revision??null};}
 if(remote)return {mode:"remote",payload:clean(remote.payload),revision:remote.revision,previewPreserved:!!preview&&!same(clean(preview),clean(remote.payload))};
 if(local?.payload)return {mode:"upload",payload:clean(local.payload),revision:null};
 if(preview)return {mode:"upload",payload:clean(preview),revision:null};
 return {mode:"empty",payload:clean(null),revision:null};
}
async function readOne(c,owner,id,table,cols){const q=await c.from(table).select(cols).eq("user_id",owner).eq("workspace_id",id).maybeSingle();if(q.error)throw q.error;return q.data;}
const readState=(c,owner,id)=>readOne(c,owner,id,TABLE,"payload,revision,updated_at");
async function writeState(c,owner,id,payload,revision){
 const next=(revision??0)+1,row={payload:copy(clean(payload)),revision:next,updated_at:new Date().toISOString()};
 const q=revision===null?await c.from(TABLE).insert({user_id:owner,workspace_id:id,...row}).select("revision").single():await c.from(TABLE).update(row).eq("user_id",owner).eq("workspace_id",id).eq("revision",revision).select("revision").maybeSingle();
 if(q.error){if(q.error.code==="23505")return {conflict:true};throw q.error;}return q.data?{revision:q.data.revision}:{conflict:true};
}
function createReader(){const archive=new Map(),versions=new Map(),cached=new Map();
 return async function read(c,owner,id){
  const [bet,settings,research,board,manifest]=await Promise.all([readState(c,owner,id),readOne(c,owner,id,"golf_accuracy_settings","payload,revision,updated_at"),readOne(c,owner,id,"golf_tournament_research","payload,updated_at"),readOne(c,owner,id,"golf_tournament_boards","board_data,event_name,updated_at,tour"),c.from("golf_accuracy_archive").select("calendar_year,updated_at").eq("user_id",owner)]);
  if(manifest.error)throw manifest.error;if(board?.tour!=="pga")throw Error("PGA workspace not available");
  const payload=settings?.payload?copy(settings.payload):null;if(payload)payload.common={...payload.common,event:board.event_name};
  const from=Number(payload?.common?.from),to=Number(payload?.common?.to),selected=(manifest.data||[]).filter(r=>r.calendar_year>=from&&r.calendar_year<=to).sort((a,b)=>a.calendar_year-b.calendar_year),sig=JSON.stringify([bet?.revision,settings?.revision,research?.updated_at,board.updated_at,selected]);
  const ck=owner+":"+id,prior=cached.get(ck);if(prior?.sig===sig)return prior;
  for(const r of selected){const y=r.calendar_year,k=owner+":"+y;if(versions.get(k)===r.updated_at&&archive.has(k))continue;const z=await c.from("golf_accuracy_archive").select("payload,updated_at").eq("user_id",owner).eq("calendar_year",y).single();if(z.error)throw z.error;if(!Array.isArray(z.data?.payload?.rows))throw Error("Invalid archive year "+y);archive.set(k,z.data.payload);versions.set(k,z.data.updated_at);}
  const out={sig,bet,payload,revision:settings?.revision,history:research?.payload?.rows||[],board:board.board_data||{},event:board.event_name,archive:new Map(selected.map(r=>[r.calendar_year,archive.get(owner+":"+r.calendar_year)]))};cached.set(ck,out);return out;
 };
}
const api={clean,decide,readState,writeState,createReader};if(typeof module!=="undefined")module.exports=api;else root.AccuracyBetCloud=api;
})(globalThis);