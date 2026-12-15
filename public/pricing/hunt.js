/* Dec 6: Stag Hunt Data, the playable example on Pricing. Loaded by /pricing/ only.
   Everything here is SIMULATED. No real deal, member or company is in it, and nothing is sent or saved.

   One simulated world drives every chart, so the numbers agree with each other:
   - Members grow each season; each member shares about one deal every other season, inside a hunt of 4 to 11 people.
   - Spaces move with a shared market swing, a swing for their group (AI and software, energy, life sciences,
     money and consumer, hard tech), and their own noise, so "how spaces move together" is real, not random.
   - Every deal has a hidden quality. Each other member in the hunt votes yes or no on their own, from a noisy read
     of that quality. A deal's yes rate is the share of those votes.
   - Better deals are more likely to raise again, month by month. A deal that hasn't raised yet is still open, so
     "time to next round" counts it only for the months it has been around (no peeking at the future).
   Moving the season bar shows the world as it stood at the end of that season. */
(function(){
const host=document.getElementById("dash");if(!host)return;
/* Dec 10: one simulated world per deal type (Jonathan: "it's not only going to show just venture-backed deals").
   Same model for each; only the spaces, their groups, how many deals, and the "what happened next" event differ. */
// name, short name, starting weight, drift per season, group, quality tilt
const TYPES={
venture:{name:"Venture",seed:20270101,vol:1,G:["AI and software","Energy","Life sciences","Money and consumer","Hard tech"],
 ev:{full:"raised a next round",past:"raised again",cap:"Raised a next round",title:"Time to next round",rate:"Next-round rate",ing:"raising again"},
 SP:[["AI infrastructure","AI infra",10,.08,0,.15],["AI applications","AI apps",13,.04,0,-.05],["Nuclear","Nuclear",3,.11,1,.2],["Fusion","Fusion",1.4,.13,1,.05],
 ["Climate","Climate",7.5,0,1,-.15],["Grid & storage","Grid",5.2,.06,1,.1],["Bio","Bio",8,-.01,2,0],["Health care","Health",9,-.02,2,-.05],["Fintech","Fintech",10,-.04,3,-.1],
 ["Defense","Defense",4.6,.08,4,.15],["Space","Space",2.9,.07,4,.05],["Robotics","Robotics",5.3,.06,4,.05],["Developer tools","Dev tools",8,-.01,0,-.05],["Consumer","Consumer",11,-.05,3,-.2]]},
pe:{name:"Private equity",seed:20270202,vol:.4,G:["Software and tech","Industrials","Health","Consumer","Services"],
 ev:{full:"reached an exit",past:"exited",cap:"Reached an exit",title:"Time to exit",rate:"Exit rate",ing:"exiting"},
 SP:[["Software buyouts","Software",12,.04,0,.1],["IT services","IT svcs",7,.01,0,-.05],["Industrial products","Industrial",9,.02,1,.05],["Aerospace & defense","Aero & def",4,.07,1,.15],
 ["Logistics","Logistics",6,-.02,1,-.05],["Health care services","Health svcs",9,-.01,2,-.1],["Pharma services","Pharma svcs",5,.04,2,.1],["Consumer brands","Brands",8,-.04,3,-.15],
 ["Restaurants & retail","Retail",6,-.05,3,-.2],["Financial services","Fin svcs",7,.02,4,0],["Business services","Biz svcs",10,.01,4,0],["Energy services","Energy svcs",4,.05,1,.05]]},
re:{name:"Real estate",seed:20270303,vol:.5,G:["Housing","Offices","Industrial","Specialty","Hospitality"],
 ev:{full:"sold or refinanced",past:"sold or refinanced",cap:"Sold or refinanced",title:"Time to sale or refinance",rate:"Sale or refinance rate",ing:"selling or refinancing"},
 SP:[["Multifamily","Multifamily",14,.02,0,.05],["Single-family rental","SFR",7,.03,0,.05],["Student housing","Student",3,.04,0,.1],["Office","Office",9,-.08,1,-.25],
 ["Medical office","Med office",4,.02,1,.05],["Industrial & logistics","Industrial",11,.04,2,.1],["Data centers","Data ctrs",4,.12,2,.2],["Self storage","Storage",4,.01,3,0],
 ["Retail","Retail",6,-.03,3,-.15],["Senior living","Senior",4,.05,3,.05],["Hotels","Hotels",5,.01,4,-.05],["Land","Land",3,0,3,-.1]]},
credit:{name:"Private credit",seed:20270404,vol:.35,G:["Direct lending","Asset-based","Real estate debt","Specialty","Venture debt"],
 ev:{full:"was repaid in full",past:"was repaid",cap:"Repaid in full",title:"Time to repayment",rate:"Repayment rate",ing:"being repaid"},
 SP:[["Senior loans","Senior",14,.02,0,.1],["Unitranche","Unitranche",9,.03,0,.05],["Mezzanine","Mezz",5,-.02,0,-.1],["Equipment finance","Equipment",5,.02,1,.05],
 ["Consumer loans","Consumer",6,-.02,1,-.15],["Receivables","Receivables",5,.03,1,.05],["Bridge loans","Bridge",6,.01,2,-.05],["Construction loans","Construction",5,-.02,2,-.1],
 ["Litigation finance","Litigation",2.5,.05,3,0],["Royalties","Royalties",2.5,.04,3,.05],["Venture debt","Venture debt",6,.02,4,-.05],["Distressed","Distressed",3,.04,3,-.2]]},
other:{name:"Other",seed:20270505,vol:.2,G:["Funds","Real assets","Infrastructure","Collectibles","Small business"],
 ev:{full:"had a payout or sale",past:"paid out or sold",cap:"Had a payout or sale",title:"Time to a payout or sale",rate:"Payout or sale rate",ing:"paying out or selling"},
 SP:[["Fund stakes","Funds",9,.03,0,.05],["Secondaries","Secondaries",6,.06,0,.1],["Farmland","Farmland",4,.02,1,.05],["Timber","Timber",2.5,.01,1,0],
 ["Infrastructure","Infra",7,.04,2,.1],["Renewable projects","Renewables",6,.05,2,.05],["Art","Art",3,-.02,3,-.1],["Sports teams","Sports",2.5,.06,3,.1],
 ["Collectibles","Collectibles",3,-.03,3,-.2],["Search funds","Search funds",5,.03,4,.05],["Franchises","Franchises",5,0,4,-.05],["Music royalties","Music",3,.02,1,0]]}
};
let cur=null;
function mount(key){
const TY=TYPES[key],root=document.createElement("div");host.appendChild(root);const live=[];
const reduce=matchMedia("(prefers-reduced-motion: reduce)").matches;
const esc=s=>String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;");
const fmt=n=>Math.round(n).toLocaleString("en-US");
const pct=(x,d)=>(100*x).toFixed(d==null?1:d)+"%";
const sg=(x,f)=>(x>0?"+":x<0?"−":"")+f(Math.abs(x));
const cap=w=>w[0].toUpperCase()+w.slice(1);
const sum=a=>a.reduce((x,y)=>x+y,0),mean=a=>a.length?sum(a)/a.length:0;
const sdev=a=>{const m=mean(a);return Math.sqrt(mean(a.map(x=>(x-m)*(x-m))))};
const median=a=>{const b=a.slice().sort((x,y)=>x-y);return b.length?b[b.length>>1]:0};

/* ---------------- the simulated world ---------------- */
let seed=TY.seed;const rnd=()=>(seed=(seed*1664525+1013904223)>>>0)/4294967296;
const gauss=()=>{const u=rnd()||1e-9,v=rnd();return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v)};
const SEAS=["winter","spring","summer","fall"],Q=12,WK=13;
const label=q=>"Year "+(Math.floor(q/4)+1)+", "+SEAS[q%4];
const short=q=>cap(SEAS[q%4]).slice(0,3)+" Y"+(Math.floor(q/4)+1);
const SP=TY.SP;
const N=SP.length,GC=i=>`var(--c${SP[i][4]})`,GROUPS=TY.G;
const members=[],hunts=[],cnt=[];
for(let q=0;q<Q;q++){members.push(Math.round(500*Math.pow(1.3,q)*(1+.02*gauss())));hunts.push(Math.round(members[q]/7))}
const lvl=SP.map(p=>Math.log(p[2]));
for(let q=0;q<Q;q++){
  const mkt=gauss(),grp=[0,1,2,3,4].map(gauss);
  if(q)for(let i=0;i<N;i++)lvl[i]+=SP[i][3]+.05*mkt+.08*grp[SP[i][4]]+.05*gauss();
  const w=lvl.map(Math.exp),tw=sum(w),T=Math.round(members[q]*TY.vol*(.58+.02*gauss()));
  cnt.push(w.map(x=>Math.round(T*x/tw)));
}
const tot=q=>sum(cnt[q]);
// weekly rhythm: a mild yearly wave and a holiday dip at the end of each year
const wkw=[...Array(Q*WK)].map((_,w)=>(1+.08*Math.sin(2*Math.PI*w/52-1.2))*(w%52>=50?.6:1)*Math.exp(.09*gauss()));
const D=[];
for(let q=0;q<Q;q++){
  const ws=wkw.slice(q*WK,q*WK+WK).map((v,k)=>v*Math.pow(1.3,(k-6)/WK)),wsum=sum(ws);
  for(let i=0;i<N;i++)for(let k=0;k<cnt[q][i];k++){
    let r=rnd()*wsum,w=0;while(w<WK-1&&(r-=ws[w])>0)w++;
    const qual=gauss()+SP[i][5],V=3+Math.floor(rnd()*9),p=1/(1+Math.exp(-(-.75+1*qual+.35*gauss())));
    let y=0;for(let v=0;v<V;v++)if(rnd()<p)y++;
    const h=Math.min(.06,.0045*Math.exp(.75*qual));let T=2+Math.ceil(Math.log(rnd()||1e-9)/Math.log(1-h));if(T>36)T=99;
    D.push({q,i,w:q*WK+w,yr:y/V,yes:y,inv:y>0&&rnd()<.45*y/V,T,hunt:Math.floor(rnd()*hunts[q]),tie:rnd()});
  }
}
const ageAt=(d,s)=>((s+1)*WK-d.w-.5)*3/WK; // months between sharing and the end of season s

/* the world as it stood at the end of each season, worked out once and kept */
const shareOf=(q,i)=>cnt[q][i]/tot(q);
const dl=SP.map((_,i)=>[0].concat([...Array(Q-1)].map((_,t)=>Math.log(shareOf(t+1,i)/shareOf(t,i)))));
const Z=SP.map((_,i)=>dl[i].map((x,t)=>{if(!t)return 0;const h=dl[i].slice(1,t+1),m=mean(h),sd=Math.max(.035,sdev(h));return (x-m)/sd+m/.07}));
const yesBy=[...Array(Q)].map(()=>SP.map(()=>[0,0]));D.forEach(d=>{const a=yesBy[d.q][d.i];a[0]+=d.yr;a[1]++});
const yesRate=(q,i)=>yesBy[q][i][1]?yesBy[q][i][0]/yesBy[q][i][1]:0;
const yesAll=q=>{let a=0,n=0;for(let i=0;i<N;i++){a+=yesBy[q][i][0];n+=yesBy[q][i][1]}return a/n};
const snaps=[];
function snap(s){
  if(snaps[s])return snaps[s];
  const seen=D.filter(d=>d.q<=s);
  // calibration: deals at least 18 months old, by tenth of yes rate; "raised" means within 18 months
  const mat=seen.filter(d=>ageAt(d,s)>=18).sort((a,b)=>a.yr-b.yr||a.tie-b.tie);
  let dec=null,ic=null,lift=null,base=null;
  if(mat.length>=300){
    dec=[...Array(10)].map((_,k)=>{const g=mat.slice(Math.floor(k*mat.length/10),Math.floor((k+1)*mat.length/10)),p=mean(g.map(d=>d.T<=18?1:0));return{p,ci:1.96*Math.sqrt(p*(1-p)/g.length),n:g.length}});
    const xs=mat.map((_,k)=>k),ys=mat.map(d=>d.T<=18?1:0),mx=mean(xs),my=mean(ys);let a=0,b=0,c=0;
    for(let k=0;k<xs.length;k++){a+=(xs[k]-mx)*(ys[k]-my);b+=(xs[k]-mx)**2;c+=(ys[k]-my)**2}
    ic=a/Math.sqrt(b*c);base=my;lift=dec[9].p/my;
  }
  // time to next round, by third of yes rate, counting each deal only while it has been around
  const srt=seen.slice().sort((a,b)=>a.yr-b.yr||a.tie-b.tie),M=24;
  const km=[0,1,2].map(g=>{const grp=srt.slice(Math.floor(g*srt.length/3),Math.floor((g+1)*srt.length/3)),ev=new Array(M+1).fill(0),cen=new Array(M+2).fill(0);
    grp.forEach(d=>{const age=Math.floor(ageAt(d,s));if(d.T<=Math.min(age,M))ev[d.T]++;else cen[Math.min(M+1,age+1)]++});
    let risk=grp.length,S=1;const out=[0],nr=[risk];
    for(let m=1;m<=M;m++){risk-=cen[m];if(risk>0)S*=1-ev[m]/risk;out.push(1-S);nr.push(risk);risk-=ev[m]}
    return{v:out,risk:nr}});
  const breadth=SP.map((_,i)=>new Set(D.filter(d=>d.q===s&&d.i===i).map(d=>d.hunt)).size/hunts[s]);
  return snaps[s]={dec,ic,lift,base,km,breadth,matN:mat.length};
}
function corr(a,b){const ma=mean(a),mb=mean(b);let n=0,x=0,y=0;for(let k=0;k<a.length;k++){n+=(a[k]-ma)*(b[k]-mb);x+=(a[k]-ma)**2;y+=(b[k]-mb)**2}return x&&y?n/Math.sqrt(x*y):0}

/* ---------------- page ---------------- */
const st={q:11,sel:2,thr:40,play:false,spin:11*90,sort:"z",dir:-1};
const TAG='<span class="hd-tag">Simulated</span>';
const card=(id,title,note,body,cls)=>`<div class="hd-card ${cls||""}" id="${id}"><div class="hd-h"><span>${title}</span>${TAG}</div>${note?`<div class="hd-note">${note}</div>`:""}${body}</div>`;
root.className="hd hd-in";
root.innerHTML=`
<div class="hd-find" id="hdHead"></div>
<div class="hd-ctl">
  <button type="button" class="hd-play" id="hdPlay" aria-label="Play through the seasons"><svg width="16" height="16" viewBox="0 0 16 16" id="hdPi" aria-hidden="true" focusable="false"></svg></button>
  <div class="hd-scrub"><label for="hdSeason" id="hdSlab"></label><input type="range" class="hd-range" id="hdSeason" min="0" max="11" step="1" value="11">
  <div class="hd-ticks" aria-hidden="true"><span>Year 1</span><span>Year 2</span><span>Year 3</span></div></div>
  <nav class="hd-jump" aria-label="Sections"><a href="#hd-market">Market</a><a href="#hd-spaces">Spaces</a><a href="#hd-calls">Member calls</a></nav>
</div>
<div class="hd-sec" id="hd-market"><div class="hd-st">The market</div><div class="hd-ss">How much is being shared, and by how many members.</div></div>
<div class="hd-kpis" id="hdKpis"></div>
<div class="hd-g hd-57">
  ${card("hdWheelC","The hunting seasons","Each ring is a year, each quarter a season. Darker means more deals. Click a season to go there.",'<svg viewBox="-44 -14 488 428" id="hdWheel" role="img" aria-label="Season wheel: deals shared in each season"></svg>',"hd-wheel")}
  ${card("hdFlowC","Deal flow","Deals shared each week, with the 13-week average and its normal range. Rings mark weeks outside it.",'<div class="hd-fig" data-c="flow"></div><div class="hd-leg"><span><i class="hd-ln nv"></i>Weekly deals</span><span><i class="hd-ln gold"></i>13-week average</span><span><i class="hd-ln band"></i>Normal range (two standard deviations)</span><span id="hdOut"></span></div>')}
</div>
<div class="hd-sec" id="hd-spaces"><div class="hd-st">Spaces</div><div class="hd-ss">Where deals are going. Click any space and every chart below follows it.</div></div>
<div class="hd-g hd-75">
  ${card("hdBarsC","Deals shared, by space","This season, sorted. The number after each count is the change from last season.",'<div class="hd-groups">'+GROUPS.map((g,k)=>`<span><i style="background:var(--c${k})"></i>${g}</span>`).join("")+'</div><div class="hd-rows" id="hdRows"></div>')}
  ${card("hdRotC","Space rotation","Where each space sits now, with its last four seasons as a trail. Spaces tend to move clockwise: improving, leading, weakening, lagging.",'<div class="hd-fig sq" data-c="rot"></div>')}
</div>
${card("hdHeatC","Which spaces are gaining ground","Each square is a space in a season. Gold means its share of deals grew faster than usual for it, blue slower. Numbers mark the biggest moves. Click a square to go there.",'<div class="hd-fig" data-c="heat"></div><div class="hd-leg"><span>Slower than usual</span><span class="hd-grad"></span><span>Faster than usual</span><span>Outlined: the space and season you\'re on</span></div>')}
<div class="hd-g hd-55">
  ${card("hdProfC",'<span id="hdPname"></span> at a glance',"",'<div id="hdProf"></div>')}
  ${card("hdCorrC","How spaces move together","How alike each pair's season-to-season changes are. Gold moves together, blue moves opposite.",'<div class="hd-fig" data-c="corr"></div>')}
</div>
${card("hdScrC","Space screener","Every space this season. Click a column to sort, a row to follow that space.",'<div class="hd-scroll"><table class="hd-tab" id="hdScr"></table></div><div class="hd-foot">Momentum: how unusual this season\'s change is for that space. Steadiness: average change divided by how much it swings. Breadth: share of hunts that shared a deal in that space.</div>')}
<div class="hd-sec" id="hd-calls"><div class="hd-st">Member calls</div><div class="hd-ss">Every member rates each deal on their own, before seeing anyone else's call. Then we watch what happens.</div></div>
<div class="hd-g hd-55">
  ${card("hdRateC",'How members rated <span id="hdRsp"></span>',"",'<div class="hd-rate"><div class="hd-waf" id="hdWaf" aria-hidden="true"></div><div><b class="hd-big" id="hdYes">0</b><div class="hd-say">of every 100 votes were yes this season, against <b id="hdAll">0</b> across all spaces.</div><svg class="hd-spark" id="hdSpark" viewBox="0 0 300 80" preserveAspectRatio="none" aria-hidden="true" focusable="false"></svg><div class="hd-leg"><span><i class="hd-ln" id="hdSkl"></i><span id="hdSkn"></span></span><span><i class="hd-ln"></i>All spaces</span><span>Year 1 to now</span></div></div></div>')}
  ${card("hdNextC","What happened next",'<span id="hdNsp"></span> deals shared at least 18 months before this season. Every deal starts with the member who shared it investing. Slide to keep only deals more members liked.','<label class="hd-sl" for="hdThr">Members who said yes: at least <output id="hdThro"></output></label><input type="range" class="hd-range" id="hdThr" min="0" max="80" step="10" value="40"><div id="hdNext"></div>')}
</div>
<div class="hd-g hd-55">
  ${card("hdCalC","Do members' yes votes mean anything?",`Share of deals that ${TY.ev.full} within 18 months, by how many members said yes. Whiskers are 95% ranges.`,'<div class="hd-fig" data-c="cal"></div><div class="hd-foot" id="hdCalF"></div>')}
  ${card("hdSurvC",TY.ev.title,`Share of deals that have ${TY.ev.past}, by the third of yes votes they got. Deals still waiting count only for the months they've been around.`,'<div class="hd-fig" data-c="surv"></div><div class="hd-leg"><span><i class="hd-ln gold"></i>Top third</span><span><i class="hd-ln nv"></i>Middle third</span><span><i class="hd-ln moss"></i>Bottom third</span></div>')}
</div>`;
const $=id=>document.getElementById(id);

/* tooltip, for mouse and touch */
const tip=document.createElement("div");tip.className="dtip";tip.hidden=true;document.body.appendChild(tip);
function showTip(e,t){tip.innerHTML=t.getAttribute("data-tip");tip.hidden=false;const r=tip.getBoundingClientRect();let x=e.clientX+14,y=e.clientY+14;if(x+r.width>innerWidth-8)x=e.clientX-r.width-14;if(y+r.height>innerHeight-8)y=e.clientY-r.height-14;tip.style.left=x+"px";tip.style.top=y+"px"}
root.addEventListener("pointermove",e=>{const t=e.target.closest("[data-tip]");t?showTip(e,t):tip.hidden=true});
root.addEventListener("pointerdown",e=>{const t=e.target.closest("[data-tip]");if(t&&e.pointerType!=="mouse")showTip(e,t)});
root.addEventListener("pointerleave",()=>tip.hidden=true);const hideTip=()=>tip.hidden=true;addEventListener("scroll",hideTip,{passive:true});

function tween(el,to,f){f=f||fmt;const from=+(el.dataset.v||0);el.dataset.v=to;if(reduce){el.textContent=f(to);return}const t0=performance.now(),step=t=>{const k=Math.min(1,(t-t0)/600),e=1-Math.pow(1-k,3);el.textContent=f(from+(to-from)*e);if(k<1)requestAnimationFrame(step)};requestAnimationFrame(step)}
const sp=(vals,hi,col)=>{const mn=Math.min(...vals),mx=Math.max(...vals),n=Q-1;return`<svg viewBox="0 0 120 26" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path class="hd-skp"${col?` style="stroke:${col}"`:""} d="${vals.map((v,k)=>(k?"L":"M")+(k*118/n+1).toFixed(1)+" "+(24-(v-mn)/(mx-mn||1)*22).toFixed(1)).join("")}"/>${hi!=null?`<circle class="hd-skd" cx="${(hi*118/n+1).toFixed(1)}" cy="${(24-(vals[hi]-mn)/(mx-mn||1)*22).toFixed(1)}" r="2.5"/>`:""}</svg>`};
const div=z=>{const t=Math.max(-1,Math.min(1,z/2.5));return t===0?"var(--sunk)":`color-mix(in srgb,${t>0?"var(--gold)":"var(--cool)"} ${Math.round(Math.abs(t)*100)}%,var(--sunk))`};
const svg=(W,H,lab,body)=>`<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${lab}">${body}</svg>`;

/* ---------------- market ---------------- */
function kpis(){const s=st.q,S=snap(s),p=Math.max(0,s-1),ser=f=>[...Array(Q)].map((_,k)=>f(k));
  const ch=(a,b)=>s?`<span class="${a>=b?"hd-up":"hd-dn"}">${sg(a/b-1,x=>pct(x,0))}</span> vs last season`:"First season";
  const medS=k=>median(SP.map((_,i)=>yesRate(k,i))),dispS=k=>sdev(SP.map((_,i)=>yesRate(k,i)));
  const T=[["Deals shared",tot(s),fmt,ch(tot(s),tot(p)),ser(tot)],["Members active",members[s],fmt,ch(members[s],members[p]),members],
    ["Median yes rate",medS(s),x=>pct(x),"Middle space's share of yes votes",ser(medS)],["Space spread",dispS(s),x=>(100*x).toFixed(1)+" pts","How far apart spaces' yes rates are",ser(dispS)],
    ["Vote signal",S.ic,x=>x.toFixed(2),`How well yes votes line up with ${TY.ev.ing} (0 = not at all)`,ser(k=>snap(k).ic||0)],["Top-tenth edge",S.lift,x=>x.toFixed(1)+"×",`Most-liked tenth ${TY.ev.past} this many times as often`,ser(k=>snap(k).lift||0)]];
  const box=$("hdKpis");if(!box.children.length)box.innerHTML=T.map((_,k)=>`<div class="hd-kpi" style="--kc:var(--k${k})"><div class="hd-kl"></div><b data-k="${k}">0</b><div class="hd-kd"></div><div class="hd-ks"></div></div>`).join("");
  T.forEach((t,k)=>{const c=box.children[k];c.querySelector(".hd-kl").textContent=t[0];const b=c.querySelector("b");
    if(t[1]==null){b.dataset.v=0;b.textContent="–";c.querySelector(".hd-kd").textContent="Needs 18 months of deals";}else{tween(b,t[1],t[2]);c.querySelector(".hd-kd").innerHTML=t[3]}
    c.querySelector(".hd-ks").innerHTML=sp(t[4],s,"var(--kc)")});
}
function wheelInit(){const P=(r,a)=>{a=a*Math.PI/180;return[(200+r*Math.sin(a)).toFixed(1),(200-r*Math.cos(a)).toFixed(1)]};
  wheelInit.arc=(r1,r2,a0,a1)=>{const[a,b]=P(r2,a0),[c,d]=P(r2,a1),[e,f]=P(r1,a1),[g,h]=P(r1,a0);return`M${a} ${b}A${r2} ${r2} 0 0 1 ${c} ${d}L${e} ${f}A${r1} ${r1} 0 0 0 ${g} ${h}Z`};
  let h="";for(let q=0;q<Q;q++){const y=Math.floor(q/4),k=q%4,r1=74+y*33;h+=`<path class="hd-seg" style="fill:var(--s${k})" data-q="${q}" d="${wheelInit.arc(r1,r1+30,k*90-43.5,k*90+43.5)}" data-tip="<b>${label(q)}</b><br>${fmt(tot(q))} deals"></path>`}
  h+='<g id="hdHand"><path class="hd-hand"/></g>';SEAS.forEach((n,k)=>{const[x,y]=P(196,k*90);h+=`<text class="hd-wl" x="${x}" y="${y}" text-anchor="middle" dominant-baseline="middle">${cap(n)}</text>`});
  h+='<text class="hd-wc1" x="200" y="190" text-anchor="middle" id="hdW1"></text><text class="hd-wc2" x="200" y="211" text-anchor="middle" id="hdW2"></text><text class="hd-wc3" x="200" y="238" text-anchor="middle" id="hdW3"></text>';
  $("hdWheel").innerHTML=h;$("hdWheel").querySelectorAll(".hd-seg").forEach(p=>p.addEventListener("click",()=>{stop();go(+p.dataset.q)}))}
function wheel(){if(!$("hdHand"))return;/* Dec 14: the wheel can be asked to redraw before wheelInit has built it */const mx=Math.max(...cnt.map((_,q)=>tot(q)));
  $("hdWheel").querySelectorAll(".hd-seg").forEach(p=>{const q=+p.dataset.q;p.style.fillOpacity=q>st.q?.05:(.14+.86*tot(q)/mx).toFixed(2);p.classList.toggle("on",q===st.q)});
  const y=Math.floor(st.q/4);$("hdHand").firstChild.setAttribute("d",wheelInit.arc(74+y*33+33,74+y*33+38,-43.5,43.5));$("hdHand").style.transform=`rotate(${st.spin}deg)`;
  $("hdW1").textContent=cap(SEAS[st.q%4]);$("hdW2").textContent="Year "+(y+1);$("hdW3").textContent=fmt(tot(st.q))+" deals"}
const wk=wkw.map((_,w)=>0);D.forEach(d=>wk[d.w]++);
function flow(W){const n=(st.q+1)*WK,H=W<520?190:230,P={l:44,r:10,t:10,b:24},iw=W-P.l-P.r,ih=H-P.t-P.b,all=Q*WK;
  const ma=[],up=[],lo=[];for(let i=0;i<all;i++){const a=wk.slice(Math.max(0,i-12),i+1),m=mean(a),sd=sdev(a);ma.push(m);up.push(m+2*sd);lo.push(Math.max(0,m-2*sd))}
  const ym=Math.max(...up,...wk)*1.05,X=i=>P.l+i*iw/(all-1),Y=v=>P.t+ih-v/ym*ih,ln=a=>a.slice(0,n).map((v,i)=>(i?"L":"M")+X(i).toFixed(1)+" "+Y(v).toFixed(1)).join("");
  let g="";for(let k=0;k<=4;k++){const v=ym*k/4;g+=`<line class="hd-gl" x1="${P.l}" x2="${W-P.r}" y1="${Y(v)}" y2="${Y(v)}"/><text class="hd-ax" x="${P.l-6}" y="${Y(v)+4}" text-anchor="end">${fmt(v)}</text>`}
  for(let y=0;y<3;y++)g+=`<text class="hd-ax" x="${X(y*52+26)}" y="${H-6}" text-anchor="middle">Year ${y+1}</text>`;
  g+=`<path class="hd-band" d="${ln(up)}${lo.slice(0,n).reverse().map((v,j)=>"L"+X(n-1-j).toFixed(1)+" "+Y(v).toFixed(1)).join("")}Z"/><path class="hd-l gold" d="${ln(ma)}"/><path class="hd-l nv" d="${ln(wk)}"/>`;
  let out=0;for(let o=13;o<n;o++)if(wk[o]>up[o]||wk[o]<lo[o]){out++;g+=`<circle class="hd-ring" cx="${X(o)}" cy="${Y(wk[o])}" r="4"/>`}
  for(let i=0;i<n;i++)g+=`<rect x="${(X(i)-iw/all/2).toFixed(1)}" y="${P.t}" width="${(iw/all).toFixed(2)}" height="${ih}" fill="transparent" data-tip="<b>Week ${i+1}</b> · ${short(Math.floor(i/WK))}<br>${fmt(wk[i])} deals<br>13-week average ${fmt(ma[i])}"/>`;
  $("hdOut").innerHTML=`<i class="hd-ln ring"></i>Outside the range (${out})`;
  return svg(W,H,"Weekly deals shared, with the 13-week average and its normal range",g)}

/* ---------------- spaces ---------------- */
function barsInit(){$("hdRows").innerHTML=SP.map((p,i)=>`<div class="hd-row" data-i="${i}" role="button" tabindex="0"><span class="hd-nm">${esc(p[0])}</span><span class="hd-tr"><span class="hd-fl"></span></span><span class="hd-vl"></span></div>`).join("");
  $("hdRows").style.height=N*32+"px";$("hdRows").querySelectorAll(".hd-row").forEach(r=>{r.addEventListener("click",()=>pick(+r.dataset.i));r.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();pick(+r.dataset.i)}})})}
function bars(){const q=st.q,ord=[...Array(N).keys()].sort((a,b)=>cnt[q][b]-cnt[q][a]),mx=cnt[q][ord[0]];
  $("hdRows").querySelectorAll(".hd-row").forEach(r=>{const i=+r.dataset.i,c=cnt[q][i],d=q?c-cnt[q-1][i]:0;r.style.top=ord.indexOf(i)*32+"px";r.classList.toggle("sel",i===st.sel);
    const fl=r.querySelector(".hd-fl");fl.style.width=(c/mx*100).toFixed(1)+"%";fl.style.background=GC(i);r.querySelector(".hd-vl").innerHTML=fmt(c)+(q?` <span class="${d>=0?"hd-up":"hd-dn"}">${sg(d,fmt)}</span>`:"")})}
function heat(W){const s=st.q,sm=W<560,lab=sm?70:120,cw=(W-lab)/(Q-1),ch=24,H=22+N*ch,ord=[...Array(N).keys()].sort((a,b)=>Z[b][Math.max(1,s)]-Z[a][Math.max(1,s)]);
  let g="";for(let t=1;t<Q;t++)g+=`<text class="hd-ax" x="${lab+(t-.5)*cw}" y="14" text-anchor="middle">${sm?(t%4===0?"Y"+(t/4+1):cap(SEAS[t%4])[0]):short(t)}</text>`;
  ord.forEach((i,r)=>{const y=22+r*ch;g+=`<text class="hd-ax ink${i===st.sel?" sel":""}" x="${lab-14}" y="${y+ch/2+4}" text-anchor="end" data-i="${i}" style="cursor:pointer">${esc(sm?SP[i][1]:SP[i][0])}</text><circle cx="${lab-7}" cy="${y+ch/2}" r="3.5" style="fill:${GC(i)}"/>`;
    for(let t=1;t<Q;t++){const z=Z[i][t],x=lab+(t-1)*cw;g+=`<rect class="hd-hc${t>s?" fut":""}" x="${(x+1).toFixed(1)}" y="${y+1}" width="${(cw-2).toFixed(1)}" height="${ch-2}" rx="2" style="fill:${div(z)}" data-i="${i}" data-q="${t}" data-tip="<b>${esc(SP[i][0])}</b> · ${short(t)}<br>${fmt(cnt[t][i])} deals, ${pct(shareOf(t,i))} of all<br>Momentum ${z.toFixed(2)}"/>`;
      if(Math.abs(z)>=1.8&&cw>=30&&t<=s)g+=`<text class="hd-cell${Math.abs(z)>2.2?" on":""}" x="${x+cw/2}" y="${y+ch/2+4}" text-anchor="middle">${z.toFixed(1)}</text>`}});
  const r=ord.indexOf(st.sel);if(s>=1)g+=`<rect class="hd-cur" x="${(lab+(s-1)*cw+1).toFixed(1)}" y="${22+r*ch+1}" width="${(cw-2).toFixed(1)}" height="${ch-2}" rx="2"/>`;
  return svg(W,H,"Which spaces are gaining ground, season by season",g)}
function rot(W){const s=Math.max(1,st.q),H=Math.min(470,Math.round(W*1.08)),p=W<480?28:40,tails=SP.map((_,i)=>{const t=[];for(let k=Math.max(1,s-3);k<=s;k++){const avg=mean([...Array(k)].map((_,j)=>j).slice(-4).map(j=>shareOf(j,i)));t.push([100*shareOf(k,i)/avg,100+100*(k>1?(dl[i][k]+dl[i][k-1])/2:dl[i][k])])}return t});
  const pts=tails.flat(),xs=Math.max(...pts.map(q=>Math.abs(q[0]-100)))*1.15||10,ys=Math.max(...pts.map(q=>Math.abs(q[1]-100)))*1.15||10;
  const X=v=>p+(v-(100-xs))/(2*xs)*(W-2*p),Y=v=>H-p-(v-(100-ys))/(2*ys)*(H-2*p);
  let g=`<rect class="hd-qg" x="${X(100)}" y="${p}" width="${W-p-X(100)}" height="${Y(100)-p}"/><rect class="hd-qb" x="${p}" y="${Y(100)}" width="${X(100)-p}" height="${H-p-Y(100)}"/><line class="hd-gl" x1="${X(100)}" x2="${X(100)}" y1="${p}" y2="${H-p}"/><line class="hd-gl" x1="${p}" x2="${W-p}" y1="${Y(100)}" y2="${Y(100)}"/>
  <text class="hd-q" x="${W-p-4}" y="${p+14}" text-anchor="end">Leading</text><text class="hd-q" x="${W-p-4}" y="${H-p-6}" text-anchor="end">Weakening</text><text class="hd-q" x="${p+4}" y="${H-p-6}">Lagging</text><text class="hd-q" x="${p+4}" y="${p+14}">Improving</text>
  <text class="hd-ax" x="${W/2}" y="${H-8}" text-anchor="middle">Share vs its own average →</text><text class="hd-ax" x="12" y="${H/2}" text-anchor="middle" transform="rotate(-90 12 ${H/2})">Momentum →</text>`;
  const zs=SP.map((_,i)=>Z[i][s]),o=[...Array(N).keys()].sort((a,b)=>zs[b]-zs[a]),lab=[st.sel,o[0],o[1],o[N-1]];
  [...Array(N).keys()].sort((a,b)=>(a===st.sel)-(b===st.sel)).forEach(i=>{const t=tails[i],hp=t[t.length-1],on=i===st.sel,cl=on?"sel":lab.includes(i)?"lab":"mute",col=GC(i);
    g+=`<path class="hd-tail ${cl}" style="stroke:${col}" d="${t.map((q,k)=>(k?"L":"M")+X(q[0]).toFixed(1)+" "+Y(q[1]).toFixed(1)).join("")}"/><circle class="hd-dot ${cl}" style="fill:${col}" cx="${X(hp[0])}" cy="${Y(hp[1])}" r="${on?7:5}" data-i="${i}" data-tip="<b>${esc(SP[i][0])}</b><br>Share vs its average ${hp[0].toFixed(0)}<br>Momentum ${hp[1].toFixed(0)}"/>`;
    if(lab.includes(i)){const right=X(hp[0])<W-110;g+=`<text class="hd-lbl${on?" sel":""}" x="${X(hp[0])+(right?10:-10)}" y="${Y(hp[1])+4}" text-anchor="${right?"start":"end"}">${esc(SP[i][0])}</text>`}});
  return svg(W,H,"Space rotation chart",g)}
function corrM(){const s=st.q;if(s<4)return null;const r=SP.map((_,i)=>dl[i].slice(1,s+1));return SP.map((_,a)=>SP.map((_,b)=>a===b?1:corr(r[a],r[b])))}
function corrC(W){const C=corrM();if(!C)return'<div class="hd-empty">Needs four seasons of deals. Move to Year 2, spring or later.</div>';
  const lab=W<480?62:76,cc=Math.min(30,(W-lab-4)/N),H=cc*N+lab;let g="";
  SP.forEach((p,a)=>{g+=`<text class="hd-ax ink${a===st.sel?" sel":""}" x="${lab-6}" y="${a*cc+cc/2+4}" text-anchor="end">${esc(p[1])}</text>`;
    SP.forEach((q,b)=>{g+=`<rect x="${(lab+b*cc+1).toFixed(1)}" y="${(a*cc+1).toFixed(1)}" width="${(cc-2).toFixed(1)}" height="${(cc-2).toFixed(1)}" rx="2" class="hd-cc${a===st.sel||b===st.sel?" hl":""}" style="fill:${a===b?"var(--line)":div(C[a][b]*2.5)}" data-tip="<b>${esc(p[0])}</b> and <b>${esc(q[0])}</b><br>${C[a][b].toFixed(2)} (1 = always together, −1 = always opposite)"/>`});
    g+=`<text class="hd-ax" x="${lab+a*cc+cc/2}" y="${N*cc+8}" text-anchor="end" transform="rotate(-50 ${lab+a*cc+cc/2} ${N*cc+8})">${esc(p[1])}</text>`});
  return svg(W,H,"How spaces move together",g)}
function profile(){const i=st.sel,s=st.q,C=corrM();$("hdPname").textContent=SP[i][0];
  const mx=Math.max(...cnt.map(c=>c[i]));
  let h=`<div class="hd-pf"><div><b class="hd-big">${fmt(cnt[s][i])}</b><span>deals this season, ${pct(shareOf(s,i))} of all</span></div><div><b class="hd-big">${pct(yesRate(s,i),0)}</b><span>of votes were yes</span></div><div><b class="hd-big">${pct(snap(s).breadth[i],0)}</b><span>of hunts shared one</span></div></div>`;
  h+=`<div class="hd-cols" role="img" aria-label="Deals each season">${cnt.map((c,q)=>`<span class="${q===s?"on":q>s?"fut":""}" style="height:${(c[i]/mx*100).toFixed(1)}%;background:${q===s?"var(--gold)":GC(i)}" data-tip="<b>${label(q)}</b><br>${fmt(c[i])} deals"></span>`).join("")}</div><div class="hd-ticks"><span>Year 1</span><span>Year 2</span><span>Year 3</span></div>`;
  if(C){const o=[...Array(N).keys()].filter(b=>b!==i).sort((a,b)=>C[i][b]-C[i][a]);h+=`<div class="hd-mw"><div><span>Moves most with</span>${o.slice(0,2).map(b=>`<button type="button" data-i="${b}">${esc(SP[b][0])} <i>${C[i][b].toFixed(2)}</i></button>`).join("")}</div><div><span>Moves against</span><button type="button" data-i="${o[N-2]}">${esc(SP[o[N-2]][0])} <i>${C[i][o[N-2]].toFixed(2)}</i></button></div></div>`}
  $("hdProf").innerHTML=h;$("hdProf").querySelectorAll("button[data-i]").forEach(b=>b.addEventListener("click",()=>pick(+b.dataset.i)))}
function screener(){const s=st.q,S=snap(s),rows=SP.map((p,i)=>{const r=dl[i].slice(1,s+1),mu=mean(r),vo=sdev(r);
    return{i,name:p[0],deals:cnt[s][i],d1:s?cnt[s][i]/cnt[s-1][i]-1:0,d4:s>=4?cnt[s][i]/cnt[s-4][i]-1:null,z:Z[i][s],yes:yesRate(s,i),vol:r.length>1?vo:null,shp:r.length>1&&vo?mu/vo:null,br:S.breadth[i]}});
  const k=st.sort;rows.sort((a,b)=>k==="name"?st.dir*a.name.localeCompare(b.name):st.dir*((a[k]??-1e9)-(b[k]??-1e9)));
  const cols=[["name","Space"],["deals","Deals"],["d1","Δ season"],["d4","Δ year"],["z","Momentum"],["yes","Yes rate"],["vol","Swings"],["shp","Steadiness"],["br","Breadth"],["","12 seasons"]];
  const n=(v,f)=>v==null?'<span class="hd-mute">–</span>':f(v);
  $("hdScr").innerHTML=`<thead><tr>${cols.map(([c,t])=>c?`<th class="${c==="name"?"":"n"}${k===c?" on":""}"><button type="button" data-s="${c}">${t}${k===c?(st.dir<0?" ↓":" ↑"):""}</button></th>`:`<th>${t}</th>`).join("")}</tr></thead><tbody>${rows.map(r=>`<tr data-i="${r.i}" class="${r.i===st.sel?"sel":""}"><td><i class="hd-gd" style="background:${GC(r.i)}"></i>${esc(r.name)}</td><td class="n">${fmt(r.deals)}</td><td class="n">${s?sg(r.d1,x=>pct(x)):"–"}</td><td class="n">${n(r.d4,v=>sg(v,x=>pct(x,0)))}</td><td class="n"><span class="hd-chip${Math.abs(r.z)>1.3?" on":""}" style="background:${div(r.z)}">${r.z.toFixed(2)}</span></td><td class="n">${pct(r.yes)}</td><td class="n">${n(r.vol,v=>pct(v))}</td><td class="n">${n(r.shp,v=>v.toFixed(2))}</td><td class="n">${pct(r.br,0)}</td><td class="hd-tsp">${sp(cnt.map(c=>c[r.i]),s,GC(r.i))}</td></tr>`).join("")}</tbody>`;
  $("hdScr").querySelectorAll("th button").forEach(b=>b.addEventListener("click",()=>{const c=b.dataset.s;if(st.sort===c)st.dir*=-1;else{st.sort=c;st.dir=c==="name"?1:-1}screener()}));
  $("hdScr").querySelectorAll("tbody tr").forEach(t=>t.addEventListener("click",()=>pick(+t.dataset.i)))}

/* ---------------- member calls ---------------- */
function ratings(){const q=st.q,i=st.sel,y=Math.round(yesRate(q,i)*100);$("hdRsp").textContent=SP[i][0];$("hdSkn").textContent=SP[i][0];$("hdSkl").style.background=GC(i);
  const w=$("hdWaf");w.style.setProperty("--wc",GC(i));if(!w.children.length)w.innerHTML="<i></i>".repeat(100);[...w.children].forEach((c,k)=>{c.style.transitionDelay=reduce?"0s":k*6+"ms";c.classList.toggle("on",k<y)});
  tween($("hdYes"),y);$("hdAll").textContent=Math.round(yesAll(q)*100);
  const xs=k=>(k/(Q-1)*300).toFixed(1),ys=v=>(76-(v-.1)*180).toFixed(1),pts=a=>a.slice(0,q+1).map((v,k)=>xs(k)+","+ys(v)).join(" ");
  $("hdSpark").innerHTML=`<polyline class="hd-sk" points="${pts([...Array(Q)].map((_,k)=>yesAll(k)))}"/><polyline class="hd-sk gold" style="stroke:${GC(i)}" points="${pts([...Array(Q)].map((_,k)=>yesRate(k,i)))}"/>`}
function next(){const s=st.q,i=st.sel;$("hdNsp").textContent=SP[i][0];$("hdThro").textContent=st.thr+"%";$("hdThr").style.setProperty("--p",st.thr/80*100+"%");
  const base=D.filter(d=>d.i===i&&ageAt(d,s)>=18);
  if(!base.length){$("hdNext").innerHTML='<div class="hd-empty">Too soon to tell. A deal needs 18 months before we count what happened. Move to Year 2, fall or later.</div>';return}
  const f=base.filter(d=>d.yr*100>=st.thr),pc=(a,fn)=>a.length?a.filter(fn).length/a.length:0;
  const R=[["Shared, sharer invested",()=>1],["Most members said yes",d=>d.yr>=.5],["Another member invested",d=>d.inv],[TY.ev.cap+" in 18 months",d=>d.T<=18]];
  let o='<div class="hd-fun">'+R.map(([n,fn])=>{const v=pc(f,fn),b=pc(base,fn);return`<div class="hd-fr"><span>${n}</span><span class="hd-tr"><span class="hd-fl" style="width:${(v*100).toFixed(1)}%;background:${GC(i)}"></span><span class="hd-bs" style="left:calc(${(b*100).toFixed(1)}% - 1px)"></span></span><span class="hd-vl">${Math.round(v*100)}%</span></div>`}).join("")+"</div>";
  const one=x=>x?"1 in "+Math.max(1,Math.round(1/x)):"None";
  o+=`<div class="hd-call"><div><b class="hd-big">${f.length?one(pc(f,d=>d.T<=18)):"–"}</b><span>${TY.ev.past}, of ${fmt(f.length)} deals that cleared the bar</span></div><div class="hd-base"><b class="hd-big">${one(pc(base,d=>d.T<=18))}</b><span>for all ${fmt(base.length)} ${esc(SP[i][0])} deals (gold line)</span></div></div>`;
  $("hdNext").innerHTML=o}
function cal(W){const S=snap(st.q);if(!S.dec){$("hdCalF").textContent="";return'<div class="hd-empty">Too soon to tell. Deals need 18 months before we count what happened. Move to Year 2, fall or later.</div>'}
  const H=W<520?210:250,P={l:40,r:10,t:16,b:38},iw=W-P.l-P.r,ih=H-P.t-P.b,mx=Math.max(.2,Math.ceil(Math.max(...S.dec.map(d=>d.p+d.ci))*10)/10),Y=v=>P.t+ih-v/mx*ih,bw=iw/10;
  let g="";for(let k=0;k<=4;k++){const v=mx*k/4;g+=`<line class="hd-gl" x1="${P.l}" x2="${W-P.r}" y1="${Y(v)}" y2="${Y(v)}"/><text class="hd-ax" x="${P.l-6}" y="${Y(v)+4}" text-anchor="end">${pct(v,0)}</text>`}
  S.dec.forEach((d,k)=>{const x=P.l+k*bw+3,w=bw-6;g+=`<rect class="hd-cb" style="fill:color-mix(in oklch,var(--gold) ${Math.round(k/9*100)}%,var(--cool))" x="${x}" y="${Y(d.p)}" width="${w}" height="${Y(0)-Y(d.p)}" rx="2" data-tip="<b>Tenth ${k+1}</b><br>${pct(d.p)} ${TY.ev.full}<br>95% range ±${pct(d.ci)}<br>${fmt(d.n)} deals"/><line class="hd-wh" x1="${x+w/2}" x2="${x+w/2}" y1="${Y(d.p+d.ci)}" y2="${Y(Math.max(0,d.p-d.ci))}"/><text class="hd-ax" x="${x+w/2}" y="${H-P.b+16}" text-anchor="middle">${k+1}</text>`});
  g+=`<line class="hd-avg" x1="${P.l}" x2="${W-P.r}" y1="${Y(S.base)}" y2="${Y(S.base)}"/><text class="hd-lbl" x="${P.l+6}" y="${Y(S.base)-6}">All deals ${pct(S.base)}</text><text class="hd-ax" x="${P.l+iw/2}" y="${H-4}" text-anchor="middle">Members' yes rate, lowest to highest tenth</text>`;
  $("hdCalF").textContent=`Based on ${fmt(S.matN)} deals old enough to count. Vote signal ${S.ic.toFixed(2)}. The most-liked tenth ${TY.ev.past} ${S.lift.toFixed(1)}× as often as the average deal.`;
  return svg(W,H,TY.ev.rate+" by tenth of member yes rate",g)}
function surv(W){const S=snap(st.q),H=W<520?210:250,P={l:40,r:W<520?12:92,t:14,b:38},iw=W-P.l-P.r,ih=H-P.t-P.b,M=24,mx=Math.max(.1,Math.ceil(Math.max(...S.km.flatMap(k=>k.v))*10)/10);
  const X=m=>P.l+m/M*iw,Y=v=>P.t+ih-v/mx*ih;let g="";
  for(let k=0;k<=4;k++){const v=mx*k/4;g+=`<line class="hd-gl" x1="${P.l}" x2="${P.l+iw}" y1="${Y(v)}" y2="${Y(v)}"/><text class="hd-ax" x="${P.l-6}" y="${Y(v)+4}" text-anchor="end">${pct(v,0)}</text>`}
  for(let m=0;m<=M;m+=6)g+=`<text class="hd-ax" x="${X(m)}" y="${H-P.b+16}" text-anchor="middle">${m}</text>`;g+=`<text class="hd-ax" x="${P.l+iw/2}" y="${H-4}" text-anchor="middle">Months after being shared</text>`;
  const nm=["Bottom third","Middle third","Top third"],cl=["moss","nv","gold"];
  [2,1,0].forEach(gi=>{const k=S.km[gi];let last=0,d=`M${X(0)} ${Y(0)}`;for(let m=1;m<=M;m++){if(k.risk[m]<30)break;d+=`H${X(m).toFixed(1)}V${Y(k.v[m]).toFixed(1)}`;last=m;
      if(m%3===0)g+=`<circle cx="${X(m)}" cy="${Y(k.v[m])}" r="8" fill="transparent" data-tip="<b>${nm[gi]}</b> · month ${m}<br>${pct(k.v[m])} ${TY.ev.past}<br>${fmt(k.risk[m])} deals still counted"/>`}
    g+=`<path class="hd-l ${cl[gi]}" d="${d}"/>`;if(last&&P.r>40)g+=`<text class="hd-lbl" x="${X(last)+6}" y="${Y(k.v[last])+4}">${nm[gi]}</text>`});
  return svg(W,H,"Share of deals that "+TY.ev.past+" over time, by member yes rate",g)}

/* ---------------- wiring ---------------- */
const CH={flow,heat,rot,corr:corrC,cal,surv};
function charts(){root.querySelectorAll(".hd-fig").forEach(f=>{const W=Math.max(260,Math.floor(f.clientWidth));f.innerHTML=CH[f.dataset.c](W)})}
root.addEventListener("click",e=>{const t=e.target.closest("[data-i]");if(!t||t.closest("#hdRows,#hdScr,#hdProf"))return;if(t.dataset.q){stop();st.sel=+t.dataset.i;go(+t.dataset.q)}else pick(+t.dataset.i)});
function head(){const q=st.q;if(!q){let a=0;for(let i=1;i<N;i++)if(cnt[0][i]>cnt[0][a])a=i;$("hdHead").textContent=`Year 1 opens. ${SP[a][0]} has the most deals in the first winter.`;return}let b=0;for(let i=1;i<N;i++)if(Z[i][q]>Z[b][q])b=i;$("hdHead").textContent=`${SP[b][0]} gained the most ground in ${label(q)}.`}
function render(){const q=st.q;$("hdSeason").value=q;$("hdSeason").style.setProperty("--p",q/11*100+"%");$("hdSlab").textContent=label(q);head();kpis();wheel();bars();profile();screener();ratings();next();charts()}
function go(q){q=Math.max(0,Math.min(11,q));st.spin+=(q-st.q)*90;st.q=q;render()}
function pick(i){st.sel=i;bars();profile();screener();ratings();next();charts()}
let timer=null,intro=null;const PLAY='<path d="M4 2l10 6-10 6z" fill="currentColor"/>',PAUSE='<path d="M3 2h3.5v12H3zM9.5 2H13v12H9.5z" fill="currentColor"/>';
function stop(){st.play=false;clearInterval(timer);clearInterval(intro);$("hdPi").innerHTML=PLAY;$("hdPlay").setAttribute("aria-label","Play through the seasons")}
function start(){stop();st.play=true;$("hdPi").innerHTML=PAUSE;$("hdPlay").setAttribute("aria-label","Pause");if(st.q===11)go(0);timer=setInterval(()=>{if(st.q>=11){stop();return}go(st.q+1)},1400)}
$("hdPlay").addEventListener("click",()=>st.play?stop():start());
$("hdSeason").addEventListener("input",e=>{stop();go(+e.target.value)});
$("hdThr").addEventListener("input",e=>{stop();st.thr=+e.target.value;next()});
root.addEventListener("keydown",e=>{if(/INPUT|BUTTON/.test(e.target.tagName)&&e.target.type!=="button")return;if(e.key==="ArrowRight"){e.preventDefault();stop();go(st.q+1)}if(e.key==="ArrowLeft"){e.preventDefault();stop();go(st.q-1)}});
/* Dec 7: everything below waits until the dashboard is about to scroll into view, so /data opens without drawing every chart first. */
function boot(){
wheelInit();barsInit();$("hdPi").innerHTML=PLAY;render();
let rw=0;const ro=new ResizeObserver(()=>{const w=root.clientWidth;if(w!==rw){rw=w;charts()}});ro.observe(root);live.push(ro);
const mo=new MutationObserver(charts);live.push(mo);mo.observe(document.documentElement,{attributes:true,attributeFilter:["data-a11y-theme"]});
/* Starts on the latest season. The first time it scrolls into view, it runs quickly through all twelve seasons once. */
if(!reduce&&"IntersectionObserver" in window){const io=new IntersectionObserver(es=>{if(!es.some(e=>e.isIntersecting))return;io.disconnect();if(st.play)return;go(0);let k=0;intro=setInterval(()=>{if(++k>11){clearInterval(intro);return}go(k)},300)},{threshold:.15});live.push(io);io.observe($("hdWheelC"))}
}
if("IntersectionObserver" in window){const bo=new IntersectionObserver(es=>{if(es.some(e=>e.isIntersecting)){bo.disconnect();boot()}},{rootMargin:"900px 0px"});live.push(bo);bo.observe(root)}else boot();
return ()=>{stop();live.forEach(o=>o.disconnect());removeEventListener("scroll",hideTip);tip.remove();root.remove()};
}
/* the deal-type tabs */
const bar=document.createElement("div");bar.className="hd-types";bar.setAttribute("role","group");bar.setAttribute("aria-label","Deal type");
bar.innerHTML=Object.keys(TYPES).map(k=>`<button type="button" data-t="${k}" aria-pressed="${k==="venture"}">${TYPES[k].name}</button>`).join("");
host.appendChild(bar);
bar.addEventListener("click",e=>{const b=e.target.closest("[data-t]");if(!b||b.getAttribute("aria-pressed")==="true")return;
  bar.querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",x===b?"true":"false"));if(cur)cur();cur=mount(b.dataset.t)});
cur=mount("venture");
/* Dec 15: the member app opens this on its Data page and calls this when you leave the page. */
window.shDashStop=()=>{if(cur)cur();cur=null;bar.remove();window.shDashStop=null};
})();
