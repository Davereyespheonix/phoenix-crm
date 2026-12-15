const fs=require('fs');const src=fs.readFileSync(__dirname+'/screen.js','utf8');
const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;
function mkBase(data){const tables={};for(const [id,recs] of Object.entries(data)){tables[id]={created:[],
 async selectRecordAsync(rid){const r=recs[rid];if(!r)return null;return{id:rid,getCellValue:f=>r[f]??null,getCellValueAsString:f=>{const v=r[f];return v==null?'':typeof v==='object'?(v.name||''):String(v)}}},
 async updateRecordAsync(rid,f){Object.assign(recs[rid],f)},async createRecordsAsync(a){this.created.push(...a)}}}
 return{getTable:id=>tables[id],tables}}
const pad=Array.from({length:1200},(_,i)=>`${i+100},"FILLER ENTITY ${i} ZZ",-0-,"SDGT",-0-`).join('\n');
const files={'/sdn.csv':`1,"GOLDEN REFINERY FZE",-0-,"IRAN",-0-\n2,"PETROV, Ivan",individual,"RUSSIA-EO14024",-0-\n`+pad,'/alt.csv':'1,10,aka,"AURUM STAR TRADING",-0-\n','/consolidated/cons_prim.csv':'9,"X Y",-0-,"SSI",-0-\n','/consolidated/cons_alt.csv':'9,1,aka,"QQ WW",-0-\n'};
async function run(cfg,data,failFetch){const base=mkBase(data);const out={};
 const fetch=async u=>{if(failFetch)return{ok:false,status:503};const p=u.replace('https://www.treasury.gov/ofac/downloads','');return{ok:true,text:async()=>files[p]}};
 await new AsyncFunction('input','output','base','fetch',src)({config:()=>cfg},{set:(k,v)=>out[k]=v},base,fetch);return{out,base,data}}
const CO='tblrZ2OYhHp239c1x',CT='tblr8dckcWwldLzM9',SC='tblCE62WFsA3sedKf';
const mk=(name,country,contacts=[])=>({[CO]:{c1:{fldPlBvEeIjUvN2dp:name,fldF1PuFeqahb71xE:country,fldACzjC4ObY6DJqk:contacts.map((_,i)=>({id:'p'+i}))}},[CT]:Object.fromEntries(contacts.map((n,i)=>['p'+i,{fld5lsYil6y7T0dGp:n,fldgxltnkTos1RSlw:[{id:'c1'}]}])),[SC]:{}});
(async()=>{const A=require('assert');let r;
 r=await run({companyId:'c1'},mk('Metales Preciosos SA de CV','Mexico',['Ana Lopez']));A.equal(r.out.result,'Clear');A.equal(r.data[CO].c1.fldLbzKPDwTAUJSfH.name,'Screened');A.equal(r.base.tables[SC].created.length,2);
 r=await run({companyId:'c1'},mk('Golden Refinery F.Z.E.','United Arab Emirates'));A.equal(r.out.result,'Review');
 r=await run({companyId:'c1'},mk('Aurum Star Trading LLC','Turkey'));A.equal(r.out.result,'Review');
 r=await run({companyId:'c1'},mk('Tehran Plating Co','Iran'));A.equal(r.out.result,'Blocked');A.equal(r.data[CO].c1.fldLbzKPDwTAUJSfH.name,'Blocked');
 r=await run({companyId:'c1'},mk('Ural Metals','Russia'));A.equal(r.out.result,'Review');
 r=await run({companyId:'c1'},mk('Clean Plating GmbH','Germany',['Ivan Petrov']));A.equal(r.out.result,'Review');A.equal(r.data[CT].p0.fldaWs3Y7eXpG0ZIv.name,'Review');
 r=await run({companyId:'c1'},mk('Clean Plating GmbH','Germany'),true);A.equal(r.out.result,'Review');A.ok(/unavailable/.test(r.base.tables[SC].created[0].fields.fld5QNCfrI61SbCcS));
 let d=mk('Clean Plating GmbH','Germany',['Ivan Petrov']);d[CO].c1.fldskQDme2QcBWagR={name:'Clear'};r=await run({contactId:'p0'},d);A.equal(r.out.result,'Review');A.equal(d[CO].c1.fldskQDme2QcBWagR.name,'Review');
 d=mk('Clean Plating GmbH','Germany',['Ana Lopez']);d[CO].c1.fldskQDme2QcBWagR={name:'Review'};r=await run({contactId:'p0'},d);A.equal(r.out.result,'Clear');A.equal(d[CO].c1.fldskQDme2QcBWagR.name,'Review');
 console.log('9/9 pass');
})().catch(e=>{console.error(e);process.exit(1)});
