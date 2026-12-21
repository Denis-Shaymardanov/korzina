const STORES=[
 {name:"Пятёрочка",address:"Рабочая, 104, Арамиль"},
 {name:"Монетка",address:"Рабочая, 104, Арамиль"},
 {name:"Чижик",address:"Щорса, 55а, Арамиль"}
];
const KEY="korzina-aramil-v1";
let items=[];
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
   const source=make("select","price-source");
   [["unverified","Источник не проверен"],["imported_file","Импорт из CSV"],["shelf_verified","Проверено по ценнику"],["store_app","Приложение выбранного магазина"],["online_delivery","Онлайн-доставка"]].forEach(([value,title])=>{const option=make("option","",title);option.value=value;source.append(option)});
   source.value=item.priceMeta[i]||"unverified";
   input.addEventListener("input",()=>{item.prices[i]=input.value;persist();renderStores();renderPlan()});
   source.addEventListener("change",()=>{item.priceMeta[i]=source.value;persist();renderPlan()});
   wrap.append(label,input,source);grid.append(wrap)});
  el.append(grid);root.append(el);
 });
 renderStores();renderPlan();
}
function totalsByStore(){return STORES.map((store,i)=>{let sum=0,count=0;items.forEach(item=>{const v=item.prices?.[i];if(validPrice(v)){sum+=Number(v);count++}});return{...store,sum,count,index:i}})}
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
 items.forEach(item=>{const candidates=STORES.map((s,i)=>({store:s,index:i,price:item.prices?.[i]})).filter(x=>validPrice(x.price)).sort((a,b)=>Number(a.price)-Number(b.price));
  if(!candidates.length){missing.push(item.name);chosen.push({name:item.name,store:null,price:null});}
  else{const c=candidates[0];total+=Number(c.price);chosen.push({name:item.name,store:c.store,price:Number(c.price),index:c.index,source:item.priceMeta?.[c.index]||"unverified"})}
 });
 const summary=make("div","plan-summary");summary.append(make("span","", "Сумма по минимальным введённым ценам"),make("strong","plan-total",money(total)));root.append(summary);
 const list=make("div","plan-list");
 chosen.forEach(row=>{const line=make("div","plan-line");line.append(make("span","plan-product",row.name),make("span","plan-choice",row.store?row.store.name+" · "+money(row.price)+" · "+({shelf_verified:"ценник проверен",store_app:"приложение магазина",online_delivery:"онлайн-доставка",imported_file:"импорт из CSV",unverified:"источник не проверен"}[row.source]||"источник не проверен"):"Нет цены"));list.append(line)});root.append(list);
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

function parseCSV(text){
 const first=(text.split(/\r?\n/,1)[0]||"");
 const delimiter=[",",";","\\t"].sort((a,b)=>first.split(b).length-first.split(a).length)[0];
 const rows=[];let row=[],cell="",quoted=false;
 for(let i=0;i<text.length;i++){
  const ch=text[i];
  if(ch==='"'&&quoted&&text[i+1]==='"'){cell+='"';i++}
  else if(ch==='"'){quoted=!quoted}
  else if(ch===delimiter&&!quoted){row.push(cell.trim());cell=""}
  else if((ch==="\n"||ch==="\r")&&!quoted){if(ch==="\r"&&text[i+1]==="\n")i++;row.push(cell.trim());if(row.some(x=>x!==""))rows.push(row);row=[];cell=""}
  else cell+=ch;
 }
 row.push(cell.trim());if(row.some(x=>x!==""))rows.push(row);
 return rows;
}
function importCSVFile(file){
 const status=document.getElementById("importStatus");
 file.text().then(text=>{
  const rows=parseCSV(text.replace(/^\\uFEFF/,""));
  if(rows.length<2)throw new Error("В файле нет строк с товарами.");
  const headers=rows[0].map(x=>x.trim().toLowerCase().replace(/[ё]/g,"е").replace(/[ _-]/g,""));
  const find=names=>headers.findIndex(h=>names.includes(h));
  const productCol=find(["товар","название","product","name"]);
  const storeCols=[
   find(["пятерочка","пятерочкацена","pyaterochka","pyatерочка"]),
   find(["монетка","монеткацена","monetka"]),
   find(["чижик","чижикцена","chizhik"])
  ];
  if(productCol<0||storeCols.every(i=>i<0))throw new Error("Не найдены столбцы. Нужны: товар, пятерочка, монетка, чижик.");
  let changed=0,added=0,skipped=0;
  rows.slice(1).forEach(cells=>{
   const name=(cells[productCol]||"").trim();if(!name){skipped++;return}
   let item=items.find(x=>x.name.trim().toLocaleLowerCase("ru")===name.toLocaleLowerCase("ru"));
   if(!item){item={id:crypto.randomUUID(),name,prices:["","",""],priceMeta:["unverified","unverified","unverified"]};items.push(item);added++}
   if(!Array.isArray(item.prices))item.prices=["","",""];
   if(!Array.isArray(item.priceMeta))item.priceMeta=["unverified","unverified","unverified"];
   storeCols.forEach((col,i)=>{
    if(col<0)return;
    const raw=(cells[col]||"").trim().replace(/\\s/g,"").replace(",",".");
    if(raw===""||!/^\\d+(\\.\\d{1,2})?$/.test(raw))return;
    item.prices[i]=raw;item.priceMeta[i]="imported_file";changed++;
   });
  });
  persist();render();
  status.textContent="Импортировано цен: "+changed+". Новых товаров: "+added+". Пропущено строк без названия: "+skipped+". Источник отмечен как CSV — проверьте его перед покупкой.";
 }).catch(error=>{status.textContent="Не удалось импортировать файл: "+error.message});
}
document.getElementById("importFile").addEventListener("change",e=>{
 const file=e.target.files?.[0];if(file)importCSVFile(file);e.target.value="";
});
document.getElementById("downloadTemplate").addEventListener("click",()=>{
 const csv="товар;пятерочка;монетка;чижик\\r\\nМолоко 1 л;89.90;92.50;85.00\\r\\nХлеб;45;;39.90";
 const link=document.createElement("a");link.href="data:text/csv;charset=utf-8,\\uFEFF"+encodeURIComponent(csv);link.download="korzina-aramil-template.csv";link.click();
});
\ndocument.getElementById("addForm").addEventListener("submit",e=>{e.preventDefault();const input=document.getElementById("productName"),name=input.value.trim();if(name){addItem(name);input.value="";input.focus()}});
document.getElementById("clearBtn").addEventListener("click",()=>{if(confirm("Удалить все товары и цены?")){items=[];save()}});
if("serviceWorker"in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));
render();