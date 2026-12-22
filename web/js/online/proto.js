var Proto=(function(){
 "use strict";
 var enc=new TextEncoder(),dec=new TextDecoder();
 function b64e(u8){
 var s="";
 for(var i=0;i<u8.length;i++)s+=String.fromCharCode(u8[i]);
 return btoa(s).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
}
 function b64d(str){
 str=String(str);
 if(!/^[A-Za-z0-9_-]*$/.test(str))throw new Error("not base64url");
 str=str.replace(/-/g,"+").replace(/_/g,"/");
 while(str.length%4)str+="=";
 var s=atob(str),u=new Uint8Array(s.length);
 for(var i=0;i<s.length;i++)u[i]=s.charCodeAt(i);
 return u;
}
 function seal(key,obj){
 var n=nacl.randomBytes(24),c=nacl.secretbox(enc.encode(JSON.stringify(obj)),n,key),out=new Uint8Array(24+c.length);
 out.set(n);out.set(c,24);
 return b64e(out);
}
 function open(key,text){
 try{
 var u=b64d(text);
 if(u.length<24+16)return null;
 var m=nacl.secretbox.open(u.subarray(24),u.subarray(0,24),key);
 if(!m)return null;
 var o=JSON.parse(dec.decode(m));
 return o&&typeof o==="object"&&!Array.isArray(o)?o:null;
}catch(e){return null;}
}
 function channel(key,me){
 var out=0,last=0;
 return{
 send:function(o){o.s=++out;o.d=me;return seal(key,o);},
 recv:function(text){
 var o=open(key,text);
 if(!o||o.d===me||(o.d!=="h"&&o.d!=="g")||!Number.isSafeInteger(o.s)||o.s<=last)return null;
 last=o.s;
 return o;
}
};
}
 function resumeId(prefix,key){
 var id=prefix+b64e(nacl.hash(key).subarray(0,16));
 try{
 var old=prefix+b64e(key),token=sessionStorage.getItem(old);
 if(token){
 sessionStorage.removeItem(old);
 if(!sessionStorage.getItem(id))sessionStorage.setItem(id,token);
}
}catch(e){}
 return id;
}
 function resumeData(id,key){
 try{
 var text=sessionStorage.getItem(id);
 if(!text)return null;
 var saved=open(key,text);
 if(saved)return saved;
 var legacy=text.startsWith("{")?JSON.parse(text):{token:text};
 if(!/^[a-zA-Z0-9_-]{16,64}$/.test(legacy.token))throw Error();
 sessionStorage.setItem(id,seal(key,legacy));
 return legacy;
 }catch(e){try{sessionStorage.removeItem(id);}catch(err){}return null;}
}
 function hexId(){
 var u=nacl.randomBytes(16),s="";
 for(var i=0;i<u.length;i++)s+=(u[i]<16?"0":"")+u[i].toString(16);
 return s;
}
 function key32(text){
 if(text.length!==43)return null;
 try{var u=b64d(text);return u.length===32?u:null;}catch(e){return null;}
}
 function guestHello(K,names){
 var id=hexId(),pair=nacl.box.keyPair();
 return{id,pair,text:seal(K,{t:"hello",pk:b64e(pair.publicKey),names})};
}
 function hostReadHello(K,text){
 var o=open(K,text),pk;
 if(!o||o.t!=="hello"||typeof o.pk!=="string")return null;
 pk=key32(o.pk);
 return pk?{pk,names:o.names}:null;
}
 function hostAccept(K,hello,auth){
 var kp=nacl.box.keyPair();
 return{text:seal(K,{t:"ok",pk:b64e(kp.publicKey),auth:auth||undefined}),chan:channel(nacl.box.before(hello.pk,kp.secretKey),"h")};
}
 function hostRefuse(K,why){return seal(K,{t:"no",why:String(why).slice(0,60)});}
 function guestAnswer(K,pair,text){
 var o=open(K,text),pk;
 if(!o)return null;
 if(o.t==="no")return{ok:false,why:typeof o.why==="string"?o.why.slice(0,60):""};
 if(o.t!=="ok"||typeof o.pk!=="string")return null;
 pk=key32(o.pk);
 return pk?{ok:true,auth:o.auth===true,chan:channel(nacl.box.before(pk,pair.secretKey),"g")}:null;
}
 return{
 resumeId,resumeData,
 b64e,b64d,seal,open,channel,hexId,
 newKey:function(){return nacl.randomBytes(32);},
 guestHello,hostReadHello,hostAccept,hostRefuse,guestAnswer
};
})();
if(typeof module!=="undefined"&&module.exports)module.exports=Proto;