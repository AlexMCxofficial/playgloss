"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const read=file=>fs.readFileSync("web/"+file,"utf8");
const Link=require("../web/js/online/link");
const Session=require("../web/js/online/session");
const Media=require("../web/js/media");
global.nacl=require("../web/js/vendor/nacl-fast.min");
const Proto=require("../web/js/online/proto");
const access=require("../native/src-tauri/capabilities/default.json").permissions;
assert.deepEqual(access.filter(p=>typeof p==="string"),["core:event:allow-listen","core:event:allow-unlisten"]);
const links=access.find(p=>p.identifier==="opener:allow-open-url").allow;
assert(links.every(({url})=>url.startsWith("https://")&&!new URL(url).hostname.includes("*")));
for(const page of fs.readdirSync("web").filter(name=>name.endsWith(".html"))){
 const html=read(page);
 for(const[,href]of html.matchAll(/href="(https?:[^"]+)"/g)){
 assert(links.some(({url})=>url.endsWith("*")?href.startsWith(url.slice(0,-1)):href===url),href);
}
 assert(html.includes("Content-Security-Policy")&&html.includes("no-referrer"));
 if(html.includes("js/words.js"))assert.match(html,/pako_inflate.min.js[\s\S]*js\/words.js/);
}
assert(!Link.hostOk("192.168.1.23:01024"));
assert(!Link.signaling("https://example.org/?private"));
assert(!Link.locationInfo({search:"?h=10.0.0.1:1024&h=10.0.0.2:1024"},true));
const key=Proto.newKey(),channel=Proto.channel(key,"g");
const entries=new Map();
global.sessionStorage={getItem:k=>entries.get(k),setItem:(k,v)=>entries.set(k,v),removeItem:k=>entries.delete(k)};
for(const prefix of["pg-resume-","playgloss-quiz-guest-"]){
 const old=prefix+Proto.b64e(key);
 entries.set(old,"rejoin");
 const id=Proto.resumeId(prefix,key);
 assert(!entries.has(old)&&!id.includes(Proto.b64e(key)));
 assert.equal(entries.get(Proto.resumeId(prefix,key.slice())),"rejoin");
 assert.notEqual(id,Proto.resumeId(prefix,Proto.newKey()));
}
delete global.sessionStorage;
for(const s of[1.5,Number.MAX_SAFE_INTEGER+1,-1])assert.equal(channel.recv(Proto.seal(key,{d:"h",s})),null);
assert.equal(channel.recv(Proto.seal(key,{d:"h",s:1})).s,1);
assert.equal(Session.cleanName("Mia\u202e"),"Mia");
const ctx=vm.createContext({});
for(const name of["power","game","wheel"])vm.runInContext(read("js/core/"+name+".js"),ctx);
const teams=["A","B"].map(name=>({name,players:[name],color:"#abcdef"}));
for(const infinite of[true,false]){
 const solo=ctx.Game.create({mode:"solo",infinite,teams:teams.slice(0,1)});
 assert.equal(ctx.Game.resign(solo),"win");
 assert(solo.over&&solo.winner===0);
}
const game=ctx.Game.create({mode:"1v1",teams});
const filter={bad:()=>false};
assert(Session.cleanSnap(game,filter));
assert.equal(Session.cleanSnap({...game,order:[0,0]},filter),null);
game.teams[1].players=[0];
assert.equal(Session.cleanSnap(game,filter),null);
const wheel={};
ctx.Wheel.draw(wheel,ctx.Wheel.slices);
ctx.Wheel.draw(wheel,ctx.Wheel.slices,ctx.Wheel.slices.map(()=>"<test>"));
assert(wheel.innerHTML.includes("&lt;test>")&&!wheel.innerHTML.includes("<test>"));
async function offline(){
 const scope="https://play.example/game/",handlers={},hit=new Response("cached");
 const lookups=[];
 vm.runInNewContext(read("sw.js"),{
 URL,Response,self:{registration:{scope},addEventListener:(name,fn)=>handlers[name]=fn},
 caches:{async match(url,options){lookups.push(url);assert(options.cacheName.endsWith(scope));return hit;}},
 fetch:async()=>{throw new Error("offline");}
});
 function request(path){
 let result;
 handlers.fetch({request:{url:scope+path,method:"GET",headers:new Headers(),mode:"navigate"},
 respondWith:response=>result=response});
 return result;
}
 assert.equal(await request("join.html?room=private#key"),hit);
 assert.equal(request("messages?room=private"),undefined);
 assert.equal(request("../play.html"),undefined);
 assert.deepEqual(lookups,[scope+"join.html"]);
}
async function main(){
 await offline();
 const gif=Buffer.from("R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==","base64");
 await Media.clipGif(new Blob([gif]));
 gif[24]=2;
 await assert.rejects(Media.clipGif(new Blob([gif])),/outside/);
 console.log("ok permissions,links,session checks,solo resignation,wheel labels,offline cache and GIF bounds");
}
main().catch(err=>{console.error(err);process.exitCode=1;});