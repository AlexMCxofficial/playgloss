(()=>{
"use strict";
const $=id=>document.getElementById(id),key="playgloss-dino",icon=$("dino");
function read(k){try{return localStorage.getItem(key+k)}catch{return null}}
function save(k,v){try{localStorage.setItem(key+k,v)}catch{}}
function sync(){
 const on=read("")==="1";
 if(icon)icon.style.display=on?"":"none";
 else if(!on)location.replace("index.html");
}
addEventListener("pageshow",sync);
addEventListener("storage",sync);
sync();
if(icon||read("")!=="1")return;
$("disable").onclick=()=>{
 save("","0");
 if(read("")==="1")$("message").textContent="Could not save this setting.";
 else sync();
};
const track=$("track"),ctx=track.getContext("2d"),message=$("message");
const colors={Dino:"#24635a",Cactus:"#417c31",Bird:"#a53645",Sand:"#f2be72",Sky:"#9ce1ed"};
let part="Dino",best=Number(read("-best"))||0,run=false,duck=false,y=0,v=0,d=0,last=0,x=245,bird=false;
for(const name of Object.keys(colors)){
 colors[name]=ColorPicker.norm(read("-"+name))||colors[name];
 const b=document.createElement("button");
 b.className="small";
 b.textContent=name;
 b.setAttribute("aria-pressed",name===part);
 b.onclick=()=>{
  part=name;
  for(const item of b.parentNode.children)item.setAttribute("aria-pressed",item===b);
  picker.set(colors[name]);
 };
 $("parts").append(b);
}
const picker=ColorPicker.create({value:colors.Dino,onChange:c=>{
 colors[part]=c;
 save("-"+part,c);
 draw();
}});
$("palette").append(picker.el);
function rect(c,a,b,w,h){
 ctx.fillStyle=c;
 ctx.fillRect(Math.round(a),Math.round(b),w,h);
}
function draw(){
 const {Sky,Sand,Dino,Cactus,Bird}=colors;
 rect(Sky,0,0,360,126);
 ctx.fillStyle="#fff3b0";
 ctx.beginPath();
 ctx.arc(294,31,16,0,7);
 ctx.fill();
 for(let i=0;i<4;i++){
  const a=i*116-d*.08%116,b=20+i%3*9;
  rect("#ffffffaa",a,b,31,3);
  rect("#ffffffaa",a+7,b-4,14,4);
 }
 ctx.globalAlpha=.55;
 for(let i=-1;i<5;i++){
  const a=i*96-d*.18%96;
  for(let j=0;j<10;j++)rect(Sand,a+j*4,98-j*3,100-j*8,4);
 }
 ctx.globalAlpha=1;
 rect(Sand,0,100,360,26);
 rect("#54270466",0,100,360,2);
 for(let i=0;i<40;i++)rect("#54270455",i*10-d%40,105+i%4*5,2+i%3,1);
 if(!bird||!run){
  const pos=bird?245:x;
  rect(Cactus,pos+5,79,6,21);
  rect(Cactus,pos,85,3,8);
  rect(Cactus,pos,91,15,3);
  rect(Cactus,pos+13,83,3,11);
  rect("#ffffff66",pos+6,80,1,18);
 }
 if(bird||!run){
  const a=bird?x:179;
  rect(Bird,a,76,17,6);
  rect(Bird,a+13,73,6,5);
  rect("#ffc24b",a-4,78,5,2);
  rect("white",a+2,77,2,2);
  rect(Bird,a+6,Math.floor(d/22)%2?80:70,6,8);
 }
 rect("#54270444",34,102,26,2);
 ctx.save();
 ctx.translate(32,100-Math.round(y));
 if(duck&&!y)ctx.scale(1,.54);
 const step=y?2:Math.floor(d/15)%2*4;
 rect(Dino,6,-6,5,6-step);
 rect(Dino,17,-6,5,2+step);
 for(let i=0;i<3;i++)rect("#eb763e",4+i*5,-17-i*2,4,6);
 rect(Dino,-4,-16,5,5);
 rect(Dino,0,-13,6,6);
 rect(Dino,5,-16,17,12);
 rect(Dino,16,-25,9,18);
 rect(Dino,19,-27,10,11);
 rect(Dino,26,-23,6,7);
 rect("#fff",21,-25,5,5);
 rect("#171920",24,-24,2,3);
 rect("#fff9",14,-10,7,4);
 rect(Dino,21,-13,5,3);
 ctx.restore();
 const score=Math.floor(d/10)+" m · Best "+best;
 if($("score").textContent!==score)$("score").textContent=score;
}
function frame(t){
 const dt=Math.min(.032,(t-last)/1000),move=dt*Math.min(225,122+d/100);
 last=t;
 d+=move;
 x-=move;
 v-=590*dt;
 y=Math.max(0,y+v*dt);
 if(x< -20){
  x=360+Math.random()*80;
  bird=Math.random()<.4;
 }
 if(x<59&&x+15>37&&(bird?y<26&&(!duck||y>0):y<19)){
  run=false;
  best=Math.max(best,Math.floor(d/10));
  save("-best",best);
  message.textContent="Game over · Jump to retry";
 }
 draw();
 if(run)requestAnimationFrame(frame);
}
function jump(){
 if(!run){
  run=true;
  d=y=0;
  x=245;
  bird=false;
  message.textContent="Go!";
  last=performance.now();
  requestAnimationFrame(frame);
 }
 if(!y)v=239;
}
track.onclick=()=>{
 track.focus({preventScroll:true});
 jump();
};
$("jump").onclick=jump;
$("duck").onkeydown=e=>{if(e.code==="Space"||e.key==="Enter")duck=true};
$("duck").onkeyup=$("duck").onblur=()=>{duck=false};
$("duck").onpointerdown=e=>{track.focus({preventScroll:true});e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);duck=true};
$("duck").onlostpointercapture=window.onblur=()=>{duck=false};
addEventListener("keydown",e=>{
 if(e.altKey||e.ctrlKey||e.metaKey||e.target.closest("#palette,input,select,textarea"))return;
 if(e.key==="ArrowDown")duck=true;
 else if(e.key==="ArrowUp"||(e.code==="Space"||e.key===" ")&&!e.target.closest("a,button:not(#jump)")){
  if(!e.repeat)jump();
 }else return;
 e.preventDefault();
});
addEventListener("keyup",e=>{if(e.key==="ArrowDown")duck=false});
draw();
})();