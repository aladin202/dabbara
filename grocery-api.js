(function(root){
const base="https://fmzflopjxhsasntfgrxt.supabase.co",key="sb_publishable_20DuIxxKxC5IbN6nQAaL9A_ZMECoEw9";
let session=null;
const production = root.location.origin === "https://aladin202.github.io" &&
  root.location.pathname.startsWith("/dabbara/");
const simulated = !production;

function fixture(retailer, query) {
 const catalog = Object.values(CATALOG).find(([name]) => name === query);
 const packs = { g: "500 g", ml: "250 ml", "pièce": "6 pièces" };
 const pack = packs[catalog?.[1]];
 return { data: { products: pack ? [{ id: "fixture", title: "Exemple fictif — " + query,
   pack_size: pack, price: retailer === "auchan" ? 3.2 : 3.5, available: true }] : [] } };
}
async function request(path,body,token){
 if (simulated) throw Error("Les appels réseau de prix sont désactivés sur cette origine.");
 const res=await fetch(base+path,{method:"POST",headers:{apikey:key,"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},body:JSON.stringify(body)});
 const data=await res.json();if(!res.ok)throw Error(data.error_description||data.message||data.error||"HTTP "+res.status);return data;
}
async function login(email,password){session=await request("/auth/v1/token?grant_type=password",{email,password});return true;}
async function token(){if(!session)throw Error("Connexion requise");if(session.expires_at && session.expires_at<Date.now()/1000+60)session=await request("/auth/v1/token?grant_type=refresh_token",{refresh_token:session.refresh_token});return session.access_token;}
async function search(retailer,query){if(simulated)return fixture(retailer,query);return request("/functions/v1/grocery-prices",{retailer,query},await token());}
async function check(){return request("/functions/v1/grocery-prices",{check:true},await token());}
function logout(){session=null;}
root.GroceryAPI={simulated,login,logout,search,check,connected:()=>!!session};
})(globalThis);