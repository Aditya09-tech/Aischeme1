const KEY = "yojanaai_session";
let current = null;
const overlay = document.createElement("div");
overlay.className = "auth-overlay";
overlay.innerHTML = `
  <section class="auth-shell" aria-labelledby="authTitle">
    <div class="auth-story">
      <span class="auth-eyebrow">✦ YojanaAI / YOUR OPPORTUNITY STARTS HERE</span>
      <div class="auth-orb">✳</div>
      <h1>Discover benefits.<br><em>Unlock possibilities.</em></h1>
      <p>Find scholarships, subsidies, and government schemes that matter to you — verified from official sources and explained by AI.</p>
      <div class="auth-story-foot">INDIA'S SCHEMES · ONE SMART PLACE</div>
    </div>
    <div class="auth-pane">
      <div class="auth-brand"><span class="auth-brand-symbol">✳</span> Yojana<span>AI</span></div>
      <span class="auth-kicker">WELCOME TO YOUR DASHBOARD</span>
      <h2 id="authTitle">Welcome back</h2>
      <p id="authHint">Sign in to discover opportunities made for you.</p>
      <div class="auth-switch"><button type="button" data-mode="login" class="selected">Sign in</button><button type="button" data-mode="register">Create account</button></div>
      <form id="authForm">
        <div id="authNameWrap" hidden><label for="authName">Full name</label><input id="authName" type="text" autocomplete="name" placeholder="Your name" minlength="2" maxlength="80"></div>
        <label for="authEmail">Email address</label><input id="authEmail" type="email" autocomplete="email" required placeholder="you@example.com">
        <label for="authPassword">Password</label><input id="authPassword" type="password" autocomplete="current-password" required minlength="8" placeholder="At least 8 characters">
        <p id="authError" class="auth-error" role="alert" aria-live="polite"></p>
        <button id="authSubmit" type="submit" class="auth-cta">Sign in <span>↗</span></button>
      </form>
      <p class="auth-note">Your password is stored as a secure hash. AI requests are sent to our backend.</p>
    </div>
  </section>`;
document.body.append(overlay);
const form=overlay.querySelector("#authForm");
const error=overlay.querySelector("#authError");
let mode="login";
function renderMode(next){
  mode=next;
  overlay.querySelector("#authTitle").textContent=next==="login"?"Welcome back":"Create your account";
  overlay.querySelector("#authHint").textContent=next==="login"?"Sign in to discover opportunities made for you.":"Start finding government schemes and scholarships.";
  overlay.querySelector("#authNameWrap").hidden=next==="login";
  overlay.querySelector("#authName").required=next==="register";
  overlay.querySelector("#authPassword").autocomplete=next==="login"?"current-password":"new-password";
  overlay.querySelector("#authSubmit").firstChild.textContent=next==="login"?"Sign in ":"Create account ";
  overlay.querySelectorAll("[data-mode]").forEach(x=>x.classList.toggle("selected",x.dataset.mode===next));
  error.textContent="";
}
overlay.querySelectorAll("[data-mode]").forEach(btn=>btn.addEventListener("click",()=>renderMode(btn.dataset.mode)));
export function getToken(){return current?.access_token || null;}
export function clearSession(){current=null;sessionStorage.removeItem(KEY);showGate();}
function showGate(){overlay.classList.remove("is-hidden");document.body.classList.add("auth-locked");}
function hideGate(){overlay.classList.add("is-hidden");document.body.classList.remove("auth-locked");}
export async function initAuth(){
  try {
    current=JSON.parse(sessionStorage.getItem(KEY)||"null");
    if(current?.access_token){
      const res=await fetch("/api/auth/me",{headers:{Authorization:"Bearer "+current.access_token}});
      if(res.ok){current.user=await res.json();hideGate();renderAccount();return;}
    }
  }catch{}
  clearSession();
}
export function renderAccount(){
  let slot=document.getElementById("accountSlot");
  if(!slot){
    slot=document.createElement("div");slot.id="accountSlot";slot.className="account-slot";
    document.querySelector(".navbar-actions")?.prepend(slot);
  }
  slot.replaceChildren();
  const name=document.createElement("span");name.textContent="Hi, "+(current?.user?.name?.split(" ")[0]||"there");
  const out=document.createElement("button");out.type="button";out.textContent="Sign out";
  out.addEventListener("click",async()=>{
    const token=getToken();clearSession();slot.replaceChildren();
    if(token)fetch("/api/auth/logout",{method:"POST",headers:{Authorization:"Bearer "+token}}).catch(()=>{});
  });
  slot.append(name,out);
}
form.addEventListener("submit",async(e)=>{
  e.preventDefault();error.textContent="";
  const btn=overlay.querySelector("#authSubmit");btn.disabled=true;
  try{
    const data={email:overlay.querySelector("#authEmail").value.trim(),password:overlay.querySelector("#authPassword").value};
    if(mode==="register")data.name=overlay.querySelector("#authName").value.trim();
    const response=await fetch("/api/auth/"+mode,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});
    const body=await response.json();
    if(!response.ok)throw new Error(typeof body.detail==="string"?body.detail:"Please check your details.");
    current=body;sessionStorage.setItem(KEY,JSON.stringify(body));hideGate();renderAccount();
  }catch(ex){error.textContent=ex.message||"Something went wrong. Try again.";}
  finally{btn.disabled=false;}
});
