/* Pure comparison helpers; no network or credentials. */
(function(root){
function packSize(s){
 const t=String(s??'').toLowerCase().replace(/,/g,'.').trim();
 const m=t.match(/^(?:(\d+)\s*[x×]\s*)?(\d+(?:\.\d+)?)\s*(kg|g|ml|cl|l|pièces?|œufs|oeufs)$/u);
 if(!m)return null;
 const n=Number(m[1]||1)*Number(m[2]),u=m[3];
 const quantity=n*({kg:1000,l:1000,cl:10}[u]||1);
 if(!Number.isFinite(quantity)||quantity<=0||!Number.isSafeInteger(Number(m[1]||1)))return null;
 if(!["kg","g","ml","cl","l"].includes(u)&&!Number.isSafeInteger(quantity))return null;
 return {quantity,unit:['kg','g'].includes(u)?'g':['ml','cl','l'].includes(u)?'ml':'pièce'};
}
function normalize(p,retailer){
 const pack=packSize(p.pack_size),price=Number(p.price);
 if(!pack||p.price==null||!Number.isFinite(price)||price<=0)return null;
 return {retailer,id:String(p.id??p.product_id??''),title:String(p.title??p.name??''),price,...pack,available:p.available===true||p.availability==='InStock',url:p.url??null};
}
function quote(p,quantity,unit){
 if(!p||!p.available||p.unit!==unit||!Number.isFinite(quantity)||quantity<=0||
   !Number.isFinite(p.quantity)||p.quantity<=0||!Number.isFinite(p.price)||p.price<=0)return null;
 const packs=Math.ceil(quantity/p.quantity);
 const totalCents=Math.round(packs*p.price*100);
 if(!Number.isSafeInteger(packs)||!Number.isSafeInteger(totalCents))return null;
 return {...p,packs,total:totalCents/100,remainder:packs*p.quantity-quantity};
}
function compare(products,quantity,unit,approvedIds){
 const approved=new Set(approvedIds||[]);
 return products.filter(p=>p&&approved.has(p.retailer+':'+p.id)).map(p=>quote(p,quantity,unit)).filter(Boolean).sort((a,b)=>a.total-b.total||a.remainder-b.remainder);
}
root.GroceryCompare={packSize,normalize,quote,compare};
})(globalThis);
