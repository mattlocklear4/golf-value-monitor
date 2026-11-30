const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const files=['weather.html','history-tables.html'].map(f=>fs.readFileSync(__dirname+'/'+f,'utf8'));
for(const html of files){
 const start=html.indexOf('function weatherBackupKey('),end=html.indexOf('\n}',html.indexOf('function groupWeatherEntries('))+2;
 const ctx=vm.createContext({});vm.runInContext(html.slice(start,end)+'\nthis.api={weatherEditionEqual,groupWeatherEntries,weatherIdentity};',ctx);
 const {weatherEditionEqual:eq,groupWeatherEntries:group}=ctx.api;
 const a=[{t:'2025-12-01T00:00:00',wind:7,rain:0}],b=[{rain:0,wind:7,t:'2025-12-01T00:00:00'}],c=[{t:'2025-12-01T00:00:00',wind:8,rain:0}];
 assert.equal(eq(a,b),true);assert.equal(eq(a,c),false);
 const rows=[['pga:1:a',{name:'Hero World Challenge · Albany GC',data:{2025:a},starts:{2025:'2025-11-30'}}],['pga:2:b',{name:'Hero World Challenge · Albany GC',data:{2024:b,2025:c},versions:{2025:'2026-11-28'},starts:{2025:'2025-11-30'}}],['pga:1:a-local-backup-2025',{name:'Hero World Challenge · Albany GC (local backup)',data:{2025:a}}],['pga:3:c',{name:'Hero World Challenge · Another Course',data:{2025:a}}],['euro:1:a',{name:'Hero World Challenge · Albany GC',data:{2025:a}}]];
 const grouped=group(rows);assert.equal(grouped.length,3);const hero=grouped.find(([k])=>k.startsWith('group:pga:')&&k.endsWith('albany gc'))[1];assert.equal(Object.keys(hero.data).length,2);assert.equal(hero.data[2025][0].wind,8);assert.equal(hero.conflicts,1);assert.equal(rows.length,5);assert.equal(rows[0][1].data[2025][0].wind,7);
 const rsm=group([['pga:1:loc',{name:'The RSM Classic · Sea Island Golf Club (Seaside Course);Sea Island Golf Club (Plantation Course)',data:{2024:a}}],['pga:2:loc',{name:'The RSM Classic · Sea Island Golf Club (Seaside / Plantation Courses)',data:{2025:b}}],['pga:3:loc',{name:'The RSM Classic · Seaside Course',data:{2025:c}}]]);
 const geo=group([['pga:478:25.004,-77.509',{name:'Hero World Challenge · 25.004,-77.509',data:{2021:a,2026:b}}],['pga:550:25.004,-77.509',{name:'Hero World Challenge · Albany GC',data:{2023:c}}]]);
 assert.equal(geo.length,1);assert.equal(geo[0][1].name,'Hero World Challenge · Albany GC');assert.equal(Object.keys(geo[0][1].data).length,3);assert.equal(geo[0][1].data[2021][0].wind,7);
 const ambiguous=group([['pga:1:25,-77',{name:'Event · 25,-77',data:{2021:a}}],['pga:2:25,-77',{name:'Event · Course A',data:{2022:a}}],['pga:3:25,-77',{name:'Event · Course B',data:{2023:a}}]]);assert.equal(ambiguous.length,3);
 const different=group([['pga:1:25,-77',{name:'Event · 25,-77',data:{2021:a}}],['pga:2:26,-77',{name:'Event · Course A',data:{2022:a}}]]);assert.equal(different.length,2);
 assert.equal(rsm.length,2);assert.equal(Object.keys(rsm.find(([,v])=>v.name.includes('Plantation'))[1].data).length,2);
}
assert.match(files[0],/archiveWeatherEdition/);assert.match(files[0],/includes recovery copies/);assert.match(files[1],/library=groupWeatherEntries\(library\)/);
console.log('Weather library grouping and recovery regression assertions passed');