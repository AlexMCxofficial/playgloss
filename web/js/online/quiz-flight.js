var QuizFlight=(function(){
 "use strict";
 var WIDTH=384,HEIGHT=256,GLIDER_X=86,RADIUS=9;
 var GATE_WIDTH=34,GATE_SPACING=146,FIRST_GATE=286,GOAL=100;
 var STEP=1/120,FLAP=-235,GRAVITY=720;
 function outcome(score){
 if(score>=GOAL)return{title:"You Win",medal:""};
 return{
 title:"Game Over",
 medal:score>=30?"Gold":score>=20?"Silver":score>=10?"Bronze":""
};
}
 function createRun(random){
 var gates=[],center=HEIGHT/2;
 var run={y:center,velocity:0,score:0,gates,ended:false};
 function addGate(x){
 center=Math.max(71,Math.min(HEIGHT-71,center+(random()-0.5)*76));
 gates.push({x,center,cleared:false});
}
 addGate(FIRST_GATE);
 addGate(FIRST_GATE+GATE_SPACING);
 run.flap=function(){if(!run.ended)run.velocity=FLAP;};
 run.step=function(){
 if(run.ended)return;
 run.velocity+=GRAVITY*STEP;
 run.y+=run.velocity*STEP;
 if(run.y<RADIUS||run.y>HEIGHT-RADIUS){
 run.ended=true;
 return;
}
 var speed=140+Math.min(run.score,60);
 var halfGap=run.halfGap();
 for(var gate of gates){
 gate.x-=speed*STEP;
 if(gate.x<GLIDER_X+RADIUS&&gate.x+GATE_WIDTH>GLIDER_X-RADIUS&&
 Math.abs(run.y-gate.center)+RADIUS>halfGap){
 run.ended=true;
 return;
}
 if(!gate.cleared&&gate.x+GATE_WIDTH<=GLIDER_X-RADIUS){
 gate.cleared=true;
 run.score+=1;
 if(run.score===GOAL){
 run.ended=true;
 return;
}
}
}
 if(gates[0].x+GATE_WIDTH<0){
 gates.shift();
 addGate(gates[gates.length-1].x+GATE_SPACING);
}
};
 run.halfGap=function(){return 54-Math.min(run.score,40)/5;};
 return run;
}
 function cover(context,img,x,y,width,height){
 var scale=Math.max(width/img.naturalWidth,height/img.naturalHeight);
 var sourceWidth=width/scale,sourceHeight=height/scale;
 context.drawImage(img,(img.naturalWidth-sourceWidth)/2,(img.naturalHeight-sourceHeight)/2,
 sourceWidth,sourceHeight,x,y,width,height);
}
 function draw(context,run,sky,avatar,square,pipe){
 context.drawImage(sky,0,0,WIDTH,HEIGHT);
 var halfGap=run.halfGap();
 run.gates.forEach(function(gate){
 var top=gate.center-halfGap,bottom=gate.center+halfGap;
 context.fillStyle=pipe;
 context.fillRect(gate.x,0,GATE_WIDTH,top);
 context.fillRect(gate.x,bottom,GATE_WIDTH,HEIGHT-bottom);
 context.fillStyle=pipe==="#2f9e44"?"#237632":"rgba(0,0,0,.25)";
 context.fillRect(gate.x,top-4,GATE_WIDTH,4);
 context.fillRect(gate.x,bottom,GATE_WIDTH,4);
});
 context.save();
 context.translate(GLIDER_X,run.y);
 context.rotate(Math.max(-0.4,Math.min(0.55,run.velocity/550)));
 context.beginPath();
 if(avatar){
 if(square)context.rect(-RADIUS,-RADIUS,2*RADIUS,2*RADIUS);
 else context.arc(0,0,RADIUS,0,Math.PI*2);
 context.save();
 context.clip();
 context.fillStyle="#24263c";
 context.fillRect(-RADIUS,-RADIUS,2*RADIUS,2*RADIUS);
 cover(context,avatar,-RADIUS,-RADIUS,2*RADIUS,2*RADIUS);
 context.restore();
 context.lineWidth=1.5;
 context.strokeStyle="#fff";
 context.stroke();
}else{
 context.arc(0,0,RADIUS,0,Math.PI*2);
 context.fillStyle="#ffda33";
 context.fill();
 context.strokeStyle="#866000";
 context.stroke();
}
 context.restore();
}
 function create(art){
 var el=QuizView.el;
 var root=el("details","quiz-panel quiz-flight"),stage=el("div","quiz-flight-stage");
 var canvas=el("canvas"),result=el("div","quiz-flight-result");
 var heading=el("h2"),finalScore=el("p"),medal=el("span","quiz-flight-medal");
 var score=el("span","quiz-flight-score"),button=QuizView.button("Start flight",activate);
 var sky=el("canvas"),context=canvas.getContext("2d"),skyContext=sky.getContext("2d");
 if(!context||!skyContext)return null;
 var run=createRun(Math.random),playing=false,disposed=false,frame=0,previous=0,elapsed=0;
 var avatar,square=art&&art.shape==="square";
 var scale=Math.min(3,Math.max(2,window.devicePixelRatio||1));
 canvas.width=sky.width=Math.round(WIDTH*scale);
 canvas.height=sky.height=Math.round(HEIGHT*scale);
 context.scale(canvas.width/WIDTH,canvas.height/HEIGHT);
 skyContext.scale(sky.width/WIDTH,sky.height/HEIGHT);

 canvas.tabIndex=0;
 canvas.setAttribute("aria-label","Flight controls.Press Space or Up to flap.");
 result.setAttribute("role","status");
 result.append(heading,finalScore,medal);
 result.hidden=true;
 stage.append(canvas,result);
 var controls=el("div","quiz-flight-controls");
 controls.append(button,score);
 root.append(el("summary","","Play Gloss Flight"),el("p","note","Tap or press Space to fly through 100 gates."),stage,controls);
 score.textContent="0/"+GOAL;
 var key="playgloss-flight",prefs={},picture,pipe,source;
 try{var saved=JSON.parse(localStorage.getItem(key));if(saved&&typeof saved==="object")prefs=saved;}catch(e){}
 var options=el("details","field"),custom=el("div"),msg=el("p","note");
 options.append(el("summary","","Customize flight"));
 root.append(options);
 function choices(parent,title,id,values){
 var row=el("div","row");
 parent.append(el("h3","",title),row);
 values.forEach(function(label,i){
 var b=QuizView.button(label,function(){
 prefs[id]=i;
 select();
 update();
});
 row.append(b);
});
 function select(){Array.from(row.children).forEach((b,i)=>b.setAttribute("aria-pressed",i===(prefs[id]||0)));}
 select();
}
 choices(options,"Background","art",["Default","Your artwork"]);
 var file=el("input"),clear=QuizView.button("Clear picture",()=>change(null));
 file.type="file";file.accept=".png,.jpg,.jpeg,.webp,.gif";
 file.setAttribute("aria-label","Flight background picture");
 var files=el("div","row filebox");
 files.append(file,clear);
 custom.append(files,msg);
 msg.setAttribute("role","status");
 options.append(custom);
 choices(custom,"Image fit","fit",["Cover","Contain"]);
 var blur=el("div","row slidebox"),range=el("input"),num=el("input"),label=el("label","numbox","Blur ");
 range.type="range";num.type="number";
 for(var input of[range,num]){
 input.min=0;input.max=10;input.value=prefs.blur||0;
 input.setAttribute("aria-label","Background blur from 0 to 10");
}
 label.append(num);blur.append(range,label);custom.append(blur);
 PGWallpaper.pair(range,num,function(v){prefs.blur=v;update();});
 choices(options,"Pipes","mode",["Default","Adapt to background","Custom"]);
 var picker=ColorPicker.create({value:prefs.color||"#2f9e44",onChange:function(hex){prefs.color=hex;update();}});
 options.append(picker.el);
 var uploaded,changed=false;
 function change(url){
 if(disposed)return;
 changed=true;uploaded=url;file.value="";
 PGMedia.data(key,url).catch(function(){msg.textContent="Could not save this change on this device.";});
 update();
}
 file.onchange=function(){
 if(file.files[0])PGWallpaper.shrink(file.files[0],msg,change,function(){file.value="";});
};
 PGMedia.data(key).then(function(url){
 if(!disposed&&!changed){uploaded=url;update(true);}
}).catch(function(){});
 PGWallpaper.ready.then(function(){if(!disposed)update(true);});
 if(art)loadArtwork(art.avatar,function(img){avatar=img;});
 update(true);
 function update(initial){
 if(!initial)try{localStorage.setItem(key,JSON.stringify(prefs));}catch(e){}
 custom.hidden=!prefs.art;
 picker.el.hidden=prefs.mode!==2;
 clear.disabled=!uploaded;
 var src=prefs.art&&(uploaded||art?.banner||PGWallpaper.get()?.poster||PGTheme.get().bgImage);
 msg.textContent=src?uploaded?"Using your flight picture.":art?.banner?"Using your banner.":"Using your wallpaper.":"Choose a picture to replace the sky.";
 if(source!==src){
 source=src;picture=null;
 loadArtwork(src,function(img){if(source===src){picture=img;background();}});
}
 background();
 paint();
}
 function background(){
 skyContext.fillStyle="#add8e6";
 skyContext.fillRect(0,0,WIDTH,HEIGHT);
 if(picture){
 skyContext.save();
 skyContext.filter="blur("+(prefs.blur||0)*scale+"px)";
 if(prefs.fit){
 var k=Math.min(WIDTH/picture.naturalWidth,HEIGHT/picture.naturalHeight);
 var w=picture.naturalWidth*k,h=picture.naturalHeight*k;
 skyContext.drawImage(picture,(WIDTH-w)/2,(HEIGHT-h)/2,w,h);
}else cover(skyContext,picture,0,0,WIDTH,HEIGHT);
 skyContext.restore();
}
 pipe=prefs.mode===1?PGTheme.contrast(sky):prefs.mode===2?picker.get():"#2f9e44";
}
 function paint(){draw(context,run,sky,avatar,square,pipe);}
 function loadArtwork(src,apply){
 if(!src)return;
 var img=new Image();
 img.onload=function(){
 if(disposed||!img.naturalWidth||!img.naturalHeight)return;
 apply(img);
 paint();
};
 img.src=src;
}
 function pause(){
 if(frame)cancelAnimationFrame(frame);
 frame=previous=elapsed=0;
}
 function resume(){
 if(playing&&!disposed&&root.open&&!document.hidden&&!frame)frame=requestAnimationFrame(tick);
}
 function activate(){
 if(disposed)return;
 if(!playing){
 run=createRun(Math.random);
 playing=true;
 result.hidden=true;
 button.textContent="Flap";
 score.textContent="0/"+GOAL;
}
 run.flap();
 resume();
}
 function tick(now){
 frame=0;
 if(previous)elapsed+=Math.min((now-previous)/1000,0.05);
 previous=now;
 var before=run.score;
 while(elapsed>=STEP&&!run.ended){
 run.step();
 elapsed-=STEP;
}
 if(run.score!==before)score.textContent=run.score+"/"+GOAL;
 paint();
 if(!run.ended)return resume();
 playing=false;
 pause();
 var end=outcome(run.score);
 heading.textContent=end.title;
 finalScore.textContent=run.score+"/"+GOAL+" gates";
 medal.textContent=end.medal?end.medal+" medal":"";
 medal.dataset.medal=end.medal.toLowerCase();
 medal.hidden=!end.medal;
 result.hidden=false;
 button.textContent="Try again";
 if(document.activeElement===canvas)button.focus();
}
 function visibility(){if(document.hidden)pause();else resume();}
 root.addEventListener("toggle",function(){if(root.open)resume();else pause();});
 canvas.addEventListener("pointerdown",function(event){
 if(event.button!==0||run.ended)return;
 event.preventDefault();
 canvas.focus({preventScroll:true});
 activate();
});
 function fly(event){
 if(!root.open||!root.isConnected||event.defaultPrevented||event.ctrlKey||event.metaKey||event.altKey||
 document.querySelector("dialog[open]")||(event.key!==" "&&event.code!=="Space"&&event.key!=="ArrowUp"))return;
 var target=event.target;
 if(target.isContentEditable||options.contains(target)||target===root.children[0]||(!root.contains(target)&&target.closest("input,textarea,select,button,a,summary")))return;
 event.preventDefault();
 if(!event.repeat)activate();
}
 document.addEventListener("keydown",fly);
 document.addEventListener("visibilitychange",visibility);
 return{
 el:root,
 dispose:function(){
 disposed=true;
 document.removeEventListener("keydown",fly);
 pause();
 document.removeEventListener("visibilitychange",visibility);
}
};
}
 return{create,createRun,outcome};
})();
if(typeof module!=="undefined"&&module.exports)module.exports=QuizFlight;