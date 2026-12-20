var PGWallpaper=(function(){
 "use strict";
 var key="playgloss-wallpaper",current,cleanup,displayed,still;
 var ready;
 function activeId(){
 try{return localStorage.getItem(key);}catch(err){return null;}
}
 function read(id){return PGMedia.validId(id)?PGMedia.data("wallpaper/"+id):Promise.resolve();}
 async function store(value){
 var id=PGMedia.id();
 await PGMedia.data("wallpaper/"+id,value);
 try{localStorage.setItem(key,id);}
 catch(err){
 await PGMedia.data("wallpaper/"+id,null).catch(function(){});
 throw err;
}
 current=value;
 return id;
}
 async function reference(){
 await ready;
 var id=activeId(),theme=PGTheme.get();
 if(id||!theme.bgImage)return id;
 var value={poster:theme.bgImage};
 var saved=await store(value);
 localStorage.removeItem("bg-image");
 refresh();
 return saved;
}
 async function set(value){
 await ready;
 await store(value);
 PGTheme.setWallpaperPoster(value.poster);
 PGTheme.set({bgType:"image",bgImage:null});
 localStorage.removeItem("bg-image");
}
 async function clear(){
 await ready;
 current=null;localStorage.removeItem(key);
 PGTheme.set({bgImage:null,bgType:"scheme"});
 PGTheme.setWallpaperPoster(null);
}
 function paint(){
 var theme=PGTheme.get(),root=document.documentElement,body=document.body;
 var next=theme.bgType==="image"&&body?current:null;
 if(displayed===next&&still===PGTheme.reduced())return;
 still=PGTheme.reduced();
 displayed=next;
 if(cleanup){cleanup();cleanup=null;}
 root.removeAttribute("data-live-wallpaper");
 if(!next)return;
 var wallpaper=document.createElement("div");
 wallpaper.className="wallpaper-layer";wallpaper.setAttribute("aria-hidden","true");
 wallpaper.style.backgroundImage='url("'+current.poster+'")';
 body.prepend(wallpaper);root.setAttribute("data-live-wallpaper","");
 var stop;
 cleanup=function(){if(stop)stop();wallpaper.remove();};
 if(current.clip&&!current.clip.type.startsWith("audio/")&&!still){
 var media=document.createElement("div");wallpaper.append(media);
 stop=PGMedia.mount(media,current.clip,false);
}
}
 var refresh=function(){PGTheme.setWallpaperPoster(current&&current.poster);paint();};
 ready=read(activeId()).then(function(value){
 current=value;
 if(activeId()&&!current&&!PGTheme.get().bgImage&&PGTheme.get().bgType==="image")PGTheme.set({bgType:"scheme"});
 refresh();
}).catch(function(){});
 PGTheme.subscribe(paint);
 document.addEventListener("DOMContentLoaded",paint);
 window.addEventListener("pageshow",function(event){
 if(event.persisted&&document.documentElement.dataset.bg==="image")paint();
});
 function pair(slider,field,save){
 var min=Number(slider.min),max=Number(slider.max);
 slider.oninput=function(){
 field.value=slider.value;
 save(Number(slider.value));
};
 field.oninput=function(){
 var n=field.valueAsNumber;
 if(Number.isInteger(n)&&n>=min&&n<=max){
 slider.value=n;
 save(n);
}
};
 field.onchange=function(){
 var n=Math.round(field.valueAsNumber);
 if(isFinite(n))slider.value=Math.max(min,Math.min(max,n));
 slider.oninput();
};
}
 function shrink(file,msg,done,failed){
 var MAX_PICTURE_FILE=20*1024*1024,MAX_EDGE=1920;
 if(!/^image\/(png|jpeg|webp|gif)$/.test(file.type)){msg.textContent="Please choose a PNG,JPEG,WebP or GIF picture.";failed();return;}
 if(file.size>MAX_PICTURE_FILE){msg.textContent="That picture is too big(the limit is 20 MB).";failed();return;}
 var reader=new FileReader();
 reader.onerror=function(){msg.textContent="The picture could not be read.";failed();};
 reader.onload=function(){
 var img=new Image();
 img.onerror=function(){msg.textContent="That file is not a picture this device can show.";failed();};
 img.onload=function(){
 var w=img.naturalWidth,h=img.naturalHeight;
 if(!w||!h){msg.textContent="That file is not a picture this device can show.";failed();return;}
 var k=Math.min(1,MAX_EDGE/Math.max(w,h)),cw=Math.max(1,Math.round(w*k)),ch=Math.max(1,Math.round(h*k));
 var cv=document.createElement("canvas");cv.width=cw;cv.height=ch;
 var cx=cv.getContext("2d");
 cx.fillStyle=getComputedStyle(document.documentElement).getPropertyValue("--bg").trim()||"#000";
 cx.fillRect(0,0,cw,ch);
 cx.drawImage(img,0,0,cw,ch);
 var q=0.85,url=cv.toDataURL("image/jpeg",q);
 while(url.length>PGTheme.MAX_IMAGE&&q>0.3){q-=0.15;url=cv.toDataURL("image/jpeg",q);}
 if(url.length>PGTheme.MAX_IMAGE){msg.textContent="That picture is too detailed to keep on this device.Try a smaller one.";failed();return;}
 done(url);
};
 img.src=reader.result;
};
 reader.readAsDataURL(file);
}
 return{pair,shrink,exists:function(id){return read(id).then(Boolean);},reference,set,clear,
 get:function(){return current;},has:function(){return!!(current||activeId());},ready};
})();