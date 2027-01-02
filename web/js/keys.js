const PGKeys=(()=>{
 const storage="playgloss-keys",mods={Control:"Ctrl",Alt:"Alt",Shift:"Shift",Meta:"Meta"};
 const defaults={b:["Ctrl+B","Meta+B"],i:["Ctrl+I","Meta+I"],u:["Ctrl+U","Meta+U"],flight:["Space","ArrowUp"],jump:["Space","ArrowUp"],duck:["Shift","ArrowDown"],nav:["Ctrl+Shift+S"]};
 function read(){
  try{
   const map=JSON.parse(localStorage.getItem(storage));
   if(map&&!map.nav)map.nav=Object.values(map).some(keys=>keys.includes("Ctrl+Shift+S"))?[]:defaults.nav;
   if(map&&Object.keys(defaults).every(a=>Array.isArray(map[a])))return map;
  }catch{}
  return defaults
 }
 function combo(e){
  const k=e.key;
  if(!k||e.isComposing||["Dead","Unidentified","Process"].includes(k))return "";
  const keys=Object.entries(mods).filter(([name])=>e[name==="Control"?"ctrlKey":name.toLowerCase()+"Key"]||k===name).map(([,label])=>label);
  if(!mods[k])keys.push(k===" "?"Space":k.length===1?k.toUpperCase():k);
  return keys.join("+");
 }
 function action(e,actions=Object.keys(defaults)){
  const k=combo(e),map=read();
  return actions.find(a=>map[a]?.includes(k));
 }
 function label(a){return read()[a].join(" / ")}
 function save(map){localStorage.setItem(storage,JSON.stringify(map))}
 return{read,combo,action,label,save,mods,defaults};
})();
document.addEventListener("keydown",e=>{
 if(e.defaultPrevented)return;
 if(!e.target.matches?.("input"))return;
 const row=e.target.closest(".frow");
 if(!row)return;
 const key=PGKeys.action(e);
 if(!["b","i","u"].includes(key))return;
 const button=(e.target.closest(".room-chat")||row).querySelector(".fmt."+key);
 if(button){
  e.preventDefault();
  if(!e.repeat)button.click();
 }
});