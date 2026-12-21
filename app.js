const STORES=[
 {id:"pyaterochka",name:"Пятёрочка",address:"Рабочая, 104, Арамиль"},
 {id:"monetka",name:"Монетка",address:"Рабочая, 104, Арамиль"},
 {id:"chizhik",name:"Чижик",address:"Щорса, 55а, Арамиль"}
];
const KEY="korzina-aramil-v1";
let items=[];
let automaticData={prices:[],updated_at:null,status:"automation-pending"};
let automaticLoadMessage="Загрузка автоматических цен…";
try{items=JSON.parse(localStorage.getItem(KEY)||"[]");if(!Array.isArray(items))items=[]}catch{items=[]}
const money=n=>new Intl.NumberFormat("ru-RU",{style:"currency",currency:"RUB",maximumFractionDigits:2}).format(n);
const validPrice=v=>v!==""&&v!==null&&Number.isFinite(Number(v))&&Number(v)>=0;
function persist(){localStorage.setItem(KEY,JSON.stringify(items))}
function save(){persist();render()}
function addItem(name){items.push({id:crypto.randomUUID(),name,prices:["","",""],priceMeta:["unverified","unverified","unverified"]});save()}
function make(tag,cls,text){const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el}
function render(){
 const root=document.getElementById("items");root.innerHTML="";
 if(!items.length)root.append(make("p","muted","Пока нет товаров. Добавьте первый выше."));
 items.forEach(item=>{
  if(!Array.isArray(item.prices))item.prices=["","",""];
  while(item.prices.length<3)item.prices.push("");
  if(!Array.isArray(item.priceMeta))item.priceMeta=["unverified","unverified","unverified"];
  while(item.priceMeta.length<3)item.priceMeta.push("unverified");
  const el=make("div","item"),top=make("div","item-top"),name=make("span","item-name",item.name);
  const del=make("button","remove","Удалить");del.onclick=()=>{items=items.filter(x=>x.id!==item.id);save()};
  top.append(name,del);el.append(top);
  const grid=make("div","price-grid");
  STORES.forEach((store,i)=>{const wrap=make("div","price-field"),label=make("label","",store.name),input=make("input");
   input.type="number";input.min="0";input.step="0.01";input.inputMode="decimal";input.placeholder="Цена ₽";input.value=item.prices[i]??"";input.setAttribute("aria-label",item.name+", "+store.name);
   input.disabled=true;input.placeholder="Нет автоцены";
   const source=make("p","muted small",item.priceMeta[i]==="shelf_verified"?"Проверено по ценнику":item.priceMeta[i]==="store_app"?"Цена из приложения магазина":"Ожидает подтверждённого источника");
   wrap.append(label,input,source);
   const indicative=(automaticData.prices||[]).find(record=>record.store_id===store.id&&record.price_type==="online_catalog"&&(record.product_name||"").trim().toLocaleLowerCase("ru")===item.name.trim().toLocaleLowerCase("ru"));
   if(indicative){const hint=make("p","catalog-hint","Каталог: "+money(Number(indicative.price))+" · не подтверждено для магазина");wrap.append(hint)}
   grid.append(wrap)});
  el.append(grid);root.append(el);
 });
 renderStores();renderPlan();
}
function isVerifiedPrice(item,index){return ["shelf_verified","store_app"].includes(item.priceMeta?.[index])&&validPrice(item.prices?.[index])}
function totalsByStore(){return STORES.map((store,i)=>{let sum=0,count=0;items.forEach(item=>{const v=item.prices?.[i];if(isVerifiedPrice(item,i)){sum+=Number(v);count++}});return{...store,sum,count,index:i}})}
function renderStores(){
 const root=document.getElementById("stores");root.innerHTML="";
 const totals=totalsByStore(),complete=items.length?totals.filter(x=>x.count===items.length):[],best=complete.length?Math.min(...complete.map(x=>x.sum)):null;
 totals.forEach(t=>{const el=make("div","store-result"+(best!==null&&t.count===items.length&&t.sum===best?" best":"")),head=make("div","result-head"),n=make("b","",t.name),total=make("span","total",t.count?money(t.sum):"—");
  head.append(n,total);const note=make("p","muted small",items.length?(t.count===items.length?"Учтены все товары":"Указаны цены для "+t.count+" из "+items.length+" товаров"):"Сначала добавьте товары");el.append(head,note);
  if(best!==null&&t.count===items.length&&t.sum===best)el.append(make("b","best-label","Минимальная полная корзина"));root.append(el)});
}
function renderPlan(){
 const root=document.getElementById("plan");root.innerHTML="";
 if(!items.length){root.append(make("p","muted","Добавьте товары и внесите хотя бы одну цену — здесь появится план покупки."));return}
 const chosen=[],missing=[];let total=0;
 items.forEach(item=>{const candidates=STORES.map((s,i)=>({store:s,index:i,price:item.prices?.[i]})).filter(x=>isVerifiedPrice(item,x.index)).sort((a,b)=>Number(a.price)-Number(b.price));
  if(!candidates.length){missing.push(item.name);chosen.push({name:item.name,store:null,price:null});}
  else{const c=candidates[0];total+=Number(c.price);chosen.push({name:item.name,store:c.store,price:Number(c.price),index:c.index,source:item.priceMeta?.[c.index]||"unverified"})}
 });
 const verifiedCount=chosen.filter(row=>row.store).length;
 if(!verifiedCount){
  root.append(make("p","muted","План покупки появится после подключения подтверждённых цен конкретных магазинов. Сейчас ни для одного товара такой цены нет."));
  return;
 }
 const summary=make("div","plan-summary");summary.append(make("span","", "Сумма по минимальным подтверждённым ценам"),make("strong","plan-total",money(total)));root.append(summary);
 const list=make("div","plan-list");
 chosen.forEach(row=>{const line=make("div","plan-line");line.append(make("span","plan-product",row.name),make("span","plan-choice",row.store?row.store.name+" · "+money(row.price)+" · "+({shelf_verified:"ценник проверен",store_app:"приложение магазина",online_delivery:"онлайн-доставка",unverified:"источник не проверен"}[row.source]||"источник не проверен"):"Нет цены"));list.append(line)});root.append(list);
 const selected=[...new Set(chosen.filter(x=>x.store).map(x=>x.index))].sort((a,b)=>a-b);
 if(selected.length){
  const stops=selected.map(i=>STORES[i]),uniqueAddresses=[...new Set(stops.map(s=>s.address+", Россия"))];
  const route=make("div","route-box");route.append(make("b","","Магазины для посещения"));
  stops.forEach(s=>route.append(make("div","route-stop",s.name+" — "+s.address)));
  const note=make("p","muted small", "Порядок показан по списку магазинов, а не рассчитан по пробкам или расстоянию. Два магазина по одному адресу можно посетить за одну остановку.");
  route.append(note);
  const params=new URLSearchParams();params.set("api","1");params.set("travelmode","walking");params.set("destination",uniqueAddresses[uniqueAddresses.length-1]);
  if(uniqueAddresses.length>1)params.set("waypoints",uniqueAddresses.slice(0,-1).join("|"));
  const link=make("a","primary map-link","Открыть точки на Google Maps");link.href="https://www.google.com/maps/dir/?"+params.toString();link.target="_blank";link.rel="noopener noreferrer";route.append(link);root.append(route);
 }
 if(missing.length){const warning=make("p","missing-note","Нет введённой цены для: "+missing.join(", ")+". Итоговая сумма неполная.");root.append(warning)}
}

document.getElementById("addForm").addEventListener("submit",e=>{e.preventDefault();const input=document.getElementById("productName"),name=input.value.trim();if(name){addItem(name);input.value="";input.focus()}});
document.getElementById("clearBtn").addEventListener("click",()=>{if(confirm("Удалить все товары и цены?")){items=[];save()}});
async function loadAutomaticPrices(){
 try{
  const response=await fetch("./data/prices.json?refresh="+Date.now(),{cache:"no-store"});
  if(!response.ok)throw new Error("HTTP "+response.status);
  automaticData=await response.json();
  items.forEach(item=>{
   item.prices=["","",""];item.priceMeta=["unverified","unverified","unverified"];
   (automaticData.prices||[]).forEach(record=>{
    if((record.product_name||"").trim().toLocaleLowerCase("ru")!==item.name.trim().toLocaleLowerCase("ru"))return;
    const index=STORES.findIndex(store=>store.id===record.store_id);
    if(index<0||!validPrice(record.price))return;
    if(record.store_verified!==true||!["shelf_verified","store_app"].includes(record.price_type))return;
    item.prices[index]=String(record.price);item.priceMeta[index]=record.price_type;
   });
  });
  const count=Number(automaticData.collection?.records_collected||0);
  automaticLoadMessage=count
   ? "Автоматически загружено "+count+" каталожных цен Чижика. Они справочные и не считаются ценами на полке."
   : (automaticData.collection?.message||"Автоматическая загрузка выполняется по расписанию. Подтверждённых цен выбранных магазинов пока нет.");
 }catch(error){automaticLoadMessage="Не удалось обновить автоматические цены: "+error.message}
 const status=document.getElementById("autoPriceStatus");if(status)status.textContent=automaticLoadMessage;
 persist();render();
}
if("serviceWorker"in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));
render();
loadAutomaticPrices();
window.addEventListener("focus",loadAutomaticPrices);
setInterval(loadAutomaticPrices,30*60*1000);