const STORE_NAMES=["Пятёрочка","Монетка","Чижик"];
const KEY="korzina-aramil-v1";
let items=JSON.parse(localStorage.getItem(KEY)||"[]");
const money=n=>new Intl.NumberFormat("ru-RU",{style:"currency",currency:"RUB",maximumFractionDigits:2}).format(n);
function save(){localStorage.setItem(KEY,JSON.stringify(items));render()}
function addItem(name){items.push({id:crypto.randomUUID(),name,prices:["","",""]});save()}
function render(){
 const root=document.getElementById("items");root.innerHTML="";
 if(!items.length)root.innerHTML='<p class="muted">Пока нет товаров. Добавьте первый выше.</p>';
 items.forEach(item=>{
  const el=document.createElement("div");el.className="item";
  const top=document.createElement("div");top.className="item-top";
  const name=document.createElement("span");name.className="item-name";name.textContent=item.name;
  const del=document.createElement("button");del.className="remove";del.textContent="Удалить";del.onclick=()=>{items=items.filter(x=>x.id!==item.id);save()};
  top.append(name,del);el.append(top);
  const grid=document.createElement("div");grid.className="price-grid";
  STORE_NAMES.forEach((store,i)=>{const wrap=document.createElement("div");wrap.className="price-field";const label=document.createElement("label");label.textContent=store;const input=document.createElement("input");input.type="number";input.min="0";input.step="0.01";input.inputMode="decimal";input.placeholder="Цена ₽";input.value=item.prices[i];input.setAttribute("aria-label",item.name+", "+store);input.addEventListener("input",()=>{item.prices[i]=input.value;localStorage.setItem(KEY,JSON.stringify(items));renderStores()});wrap.append(label,input);grid.append(wrap)});
  el.append(grid);root.append(el);
 });renderStores();
}
function renderStores(){
 const root=document.getElementById("stores");root.innerHTML="";
 const totals=STORE_NAMES.map((name,i)=>{let sum=0,count=0;items.forEach(x=>{const p=Number(x.prices[i]);if(x.prices[i]!==""&&Number.isFinite(p)&&p>=0){sum+=p;count++}});return{name,sum,count}});
 const complete=items.length>0?totals.filter(x=>x.count===items.length):[];
 const best=complete.length?Math.min(...complete.map(x=>x.sum)):null;
 totals.forEach(t=>{const el=document.createElement("div");el.className="store-result"+(best!==null&&t.count===items.length&&t.sum===best?" best":"");const head=document.createElement("div");head.className="result-head";const n=document.createElement("b");n.textContent=t.name;const total=document.createElement("span");total.className="total";total.textContent=t.count?money(t.sum):"—";head.append(n,total);const note=document.createElement("p");note.className="muted small";note.textContent=items.length?(t.count===items.length?"Учтены все товары":"Указаны цены для "+t.count+" из "+items.length+" товаров"):"Сначала добавьте товары";el.append(head,note);if(best!==null&&t.count===items.length&&t.sum===best){const tag=document.createElement("b");tag.textContent="Минимальная полная корзина";tag.style.color="#176b50";el.append(tag)}root.append(el)});
}
document.getElementById("addForm").addEventListener("submit",e=>{e.preventDefault();const input=document.getElementById("productName");const name=input.value.trim();if(name){addItem(name);input.value="";input.focus()}});
document.getElementById("clearBtn").addEventListener("click",()=>{if(confirm("Удалить все товары и цены?")){items=[];save()}});
if("serviceWorker"in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));
render();