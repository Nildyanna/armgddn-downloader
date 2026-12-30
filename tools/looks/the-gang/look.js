/*COMMON*/
{const add=(l,n,s,c)=>Object.assign(TX[l],{Gang:n,'The gang ran slowly on this PC, so here is the list.':s,'This PC cannot draw the gang.':c});
add('de','Bande','Die Bande lief auf diesem PC langsam, daher die Liste.','Dieser PC kann die Bande nicht darstellen.');
add('es','Pandilla','La pandilla iba lenta en este PC, así que aquí está la lista.','Este PC no puede mostrar la pandilla.');
add('fr','Bande','La bande était lente sur ce PC, voici donc la liste.','Ce PC ne peut pas afficher la bande.');
add('pt-BR','Turma','A turma ficou lenta neste PC, então aqui está a lista.','Este PC não consegue mostrar a turma.');
add('ru','Компания','Компания работала медленно на этом ПК, поэтому показан список.','Этот ПК не может показать компанию.')}
const STAGE={name:'Gang',slow:'The gang ran slowly on this PC, so here is the list.',none:'This PC cannot draw the gang.'};
const EDGE='#1c1230',RIM='#fff4fb',COL=['#ffe14d','#a35bff','#4fc3f7','#7cf0d0','#ff6363','#ffffff','#ff8a4d','#c6f03a'];
face='400';faceSize=.135;fam='Chango';INK.splice(0,INK.length,...[['#3d5afe','#fff'],['#ffe14d',EDGE],['#ff5d8f','#fff'],['#7cf0d0',EDGE],['#a35bff','#fff'],['#ff8a4d',EDGE],['#fff',EDGE],['#0f7a68','#fff']]);
const cv=$('c'),x2=cv.getContext('2d',{alpha:false});let W=1,H=1,DPR=1,time=0;

// ---------- Monsters: every title has its own, worked out from its name, so it is the same one each time ----------
const BODY=['M40 178V96a60 60 0 01120 0v82Z','M34 178c-14-60 18-128 66-128s80 68 66 128Z','M36 60h128v118H36Z','M100 42l78 136H22Z','M30 178c0-40 20-40 20-70 0-34 22-58 50-58s50 24 50 58c0 30 20 30 20 70Z','M100 48c44 0 74 30 74 68s-30 62-74 62-74-24-74-62 30-68 74-68Z'].map(d=>new Path2D(d));
const LID=[[['M62 62L48 24l34 24M138 62l14-38-34 24',1]],[['M100 50V24',0],['M90 16a10 10 0 1020 0 10 10 0 10-20 0',2]],[['M70 58q-22-34-34-10M130 58q22-34 34-10',0]],[['M78 52l6-28 16 18 16-18 6 28Z',2]],[],[['M80 52q-6-24-18-28M100 50V18M120 52q6-24 18-28',0]]].map(l=>l.map(([d,f])=>[new Path2D(d),f]));
function monster(seed){let h=hash(seed+'~gang')||1;const f=n=>{h=(Math.imul(h,1103515245)+12345)>>>0;return (h>>>12)%n};const b=f(6),m={b,c:COL[f(8)],l:LID[f(6)],mouth:f(5),spots:f(3),e:[]};m.d=COL[f(8)];if(m.d===m.c)m.d='#ff5d8f';const n=[2,1,2,3,2][f(5)],y=b===3?114:98;for(let i=0;i<n;i++)m.e.push([100+(i-(n-1)/2)*(n===3?30:42),y,n===1?26:n===3?13:17+f(4)]);m.y=y;m.t=h%97/10;return m}
// Drawn in a space of 200 by 180, without the pupils: those are put in fresh each time, so that they can look about.
function drawMonster(x,m,arms){x.lineJoin=x.lineCap='round';const ar=new Path2D(arms);for(const rim of [1,0]){x.lineWidth=rim?17:7;x.strokeStyle=rim?RIM:EDGE;x.stroke(ar);for(const [p,k] of m.l){if(k&&!rim){x.fillStyle=k===1?m.c:m.d;x.fill(p)}x.stroke(p)}if(!rim){x.fillStyle=m.c;x.fill(BODY[m.b])}x.stroke(BODY[m.b])}
  x.save();x.clip(BODY[m.b]);x.fillStyle=m.d;if(m.spots===1){x.beginPath();for(const [a,b,r] of [[58,140,9],[146,134,11],[132,74,6]]){x.moveTo(a+r,b);x.arc(a,b,r,0,7)}x.fill()}else if(m.spots===2)x.fillRect(20,150,160,12);x.stroke(BODY[m.b]);x.restore();x.strokeStyle=EDGE;
  x.fillStyle='#fff';for(const [a,b,r] of m.e){x.beginPath();x.arc(a,b,r,0,7);x.fill();x.stroke()}const y=m.y+34;x.beginPath();
  if(m.mouth===0){x.moveTo(82,y);x.quadraticCurveTo(100,y+16,118,y);x.stroke()}else if(m.mouth===1){x.moveTo(78,y-2);x.lineTo(122,y-2);x.quadraticCurveTo(118,y+20,100,y+20);x.quadraticCurveTo(82,y+20,78,y-2);x.fillStyle=EDGE;x.fill();x.fillStyle='#fff';x.fillRect(88,y-1,9,8);x.fillRect(103,y-1,9,8)}else if(m.mouth===2){x.moveTo(84,y+4);x.lineTo(116,y+4);x.stroke()}else if(m.mouth===3){x.arc(100,y+6,8,0,7);x.fillStyle=EDGE;x.fill()}else{x.moveTo(76,y+6);for(let i=1;i<7;i++)x.lineTo(76+i*8,y+(i%2?-2:6));x.stroke()}}
// The pupils of a set of eyes, looking at the pointer (gx, gy are where the eyes' owner stands and k its size on screen).
let ex=0,ey=0;
function look(x,e,c,ox0,oy0,k,shut){for(const [a,b,r] of e){const X=ox0+a*k,Y=oy0+b*k,R=r*k;if(shut){x.fillStyle=c;x.beginPath();x.arc(X,Y,R,0,7);x.fill();x.strokeStyle=EDGE;x.lineWidth=6*k;x.beginPath();x.moveTo(X-R*.8,Y);x.lineTo(X+R*.8,Y);x.stroke();continue}
  const dx=ex-X,dy=ey-Y,d=Math.hypot(dx,dy)||1,q=Math.min(1,d/90)*R*.42;const px=X+dx/d*q,py=Y+dy/d*q;x.fillStyle=EDGE;x.beginPath();x.arc(px,py,R*.48,0,7);x.fill();x.fillStyle='#fff';x.beginPath();x.arc(px+R*.16,py-R*.18,R*.15,0,7);x.fill()}}

// ---------- The leaders: one friend for each section, standing on the hill above the section buttons ----------
const st=`stroke="${EDGE}" stroke-width="8" stroke-linejoin="round" stroke-linecap="round"`,leg=(x,y)=>`<path d="M${x} ${y}V382" fill="none" ${st}/>`,eyeW=(x,y,r)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" ${st}/>`;
const FRIEND={
pc:{e:[[125,196,27],[196,196,27]],c:'#7cf0d0',d:`${leg(120,320)}${leg(186,320)}<rect x="50" y="120" width="220" height="210" rx="34" fill="#ffe14d" ${st}/><rect x="72" y="142" width="176" height="126" rx="20" fill="#7cf0d0" ${st}/>${eyeW(125,196,27)}${eyeW(196,196,27)}<path d="M138 240q22 20 44 0" fill="none" ${st}/><path d="M96 286v28M82 300h28" ${st}/><circle cx="194" cy="306" r="10" fill="#ff5d8f"/><circle cx="224" cy="294" r="10" fill="#ff5d8f"/><path d="M110 120L80 60M206 120l34-66" ${st}/><circle cx="80" cy="54" r="13" fill="#ff5d8f" ${st}/><circle cx="242" cy="50" r="13" fill="#ff5d8f" ${st}/>`},
vr:{e:[[122,178,25],[198,178,25]],c:'#fff',d:`${leg(126,330)}${leg(184,330)}<path d="M140 74q-6-40 20-50 26 10 16 50" fill="#7cf0d0" ${st}/><path d="M160 74c80 0 104 66 104 140s-30 126-104 126S56 290 56 214 80 74 160 74Z" fill="#a35bff" ${st}/><rect x="58" y="132" width="204" height="92" rx="30" fill="#fff" ${st}/>${eyeW(122,178,25)}${eyeW(198,178,25)}<path d="M124 262q36 46 72 0Z" fill="#ff5d8f" ${st}/>`},
apps:{e:[[132,192,24],[188,192,24]],c:'#ffd9c9',d:`${leg(120,320)}${leg(190,320)}<path d="M160 60l22 34 40-8 4 41 38 14-20 36 20 36-38 14-4 41-40-8-22 34-22-34-40 8-4-41-38-14 20-36-20-36 38-14 4-41 40 8Z" transform="translate(0,28)" fill="#ff7043" ${st}/><circle cx="160" cy="207" r="80" fill="#ffd9c9" ${st}/>${eyeW(132,192,24)}${eyeW(188,192,24)}<path d="M136 240h48" ${st}/>`},
models:{e:[[136,196,24],[186,196,24]],c:'#7cf0d0',d:`<path d="M160 20v70" ${st}/><path d="M132 40h56v44l-28 26-28-26Z" fill="#fff" ${st}/><path d="M92 360c-14-120 0-240 68-240s82 120 68 240Z" fill="#7cf0d0" ${st}/><path d="M90 300h140M90 262h140" stroke="${EDGE}" stroke-width="4"/>${eyeW(136,196,24)}${eyeW(186,196,24)}<path d="M144 238q16 14 32 0" fill="none" ${st}/>`},
music:{e:[[124,140,28],[196,140,28]],c:'#4fc3f7',d:`${leg(120,330)}${leg(190,330)}<rect x="66" y="70" width="188" height="270" rx="40" fill="#4fc3f7" ${st}/>${eyeW(124,140,28)}${eyeW(196,140,28)}<circle cx="160" cy="252" r="66" fill="#fff" ${st}/><circle cx="160" cy="252" r="40" fill="#ff7043" ${st}/><path d="M134 246q26 34 52 0Z" fill="${EDGE}"/>`},
comics:{e:[[128,186,26],[192,186,26]],c:'#ff5252',d:`${leg(126,330)}${leg(188,330)}<path d="M100 122L84 58l54 40M220 122l16-64-54 40" fill="#ff5252" ${st}/><path d="M70 340c-24-120 0-226 90-226s114 106 90 226Z" fill="#ff5252" ${st}/>${eyeW(128,186,26)}${eyeW(192,186,26)}<path d="M50 244l110 22 110-22v100l-110 22-110-22Z" fill="#fff" ${st}/><path d="M160 266v100" ${st}/><path d="M70 272l70 14v26l-70-14ZM70 312l70 14" fill="#ffe14d" stroke="${EDGE}" stroke-width="5"/>`}};
const WHERE={'PC Games':'pc','PCVR Games':'vr','Pirated PC Apps':'apps','3D Printer Models':'models',Music:'music',Comics:'comics'};
let team=[],overBtn='',floorY=0,LH=100;const heads=new Map();
// A leader's picture. The generated ones (Everything, Testing, My List, Downloads) use the monster drawing.
function head(name){let f=heads.get(name);if(f&&f.lh===LH)return f;const q=LH*DPR/300,c=document.createElement('canvas');c.width=Math.ceil(360*q);c.height=Math.ceil(420*q);const x=c.getContext('2d'),F=FRIEND[name];f={c,lh:LH,ok:false,e:null,col:''};heads.set(name,f);
  if(F){f.e=F.e;f.col=F.c;const im=new Image();im.onload=()=>{x.drawImage(im,0,0,c.width,c.height);f.ok=true;wake()};im.src='data:image/svg+xml,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${c.width}" height="${c.height}" viewBox="-20 0 360 420"><style>.o *{stroke:${RIM}!important;stroke-width:22px!important;stroke-linejoin:round;stroke-linecap:round}</style><g class="o">${F.d}</g>${F.d}</svg>`)}
  else{const m=monster(name),k=1.5;x.setTransform(q*k,0,0,q*k,30*q,64*q);drawMonster(x,m,'M36 130q-26 12-22 44M164 130q26 12 22 44');f.e=m.e.map(([a,b,r])=>[a*k+10,b*k+64,r*k]);f.col=m.c;f.ok=true}return f}
function line(){const n=$('n'),old=new Map(team.map(t=>[t.n,t]));team=[];for(const b of n.children){const r=b.getBoundingClientRect();if(!r.width)continue;const id=b.dataset.v==='sec'?b.dataset.s:b.dataset.v,name=WHERE[id]||'the '+id,o=old.get(name);team.push({n:name,x:r.left+r.width/2,top:r.top,on:b.getAttribute('aria-current')==='true',off:b.disabled,h:o?o.h:0,v:o?o.v:0,wd:r.width})}}

// ---------- The crowd ----------
const WIDTH={wide:244,square:178,tall:160};let PW=1,PH=1,TW=300,U=1,K=1,HD=1,FT=1,CX=1,CY=1,T0=90,cols=1,rowsN=1,X0=0,Y=0,vy=0,maxY=0,cells=[],dealt=-9,frameNo=0;
const pics=new Map(),asked=new Set(),bare=new Set(),jobs=[],spr=new Map();
function size(){W=Math.max(1,innerWidth);H=Math.max(1,innerHeight);DPR=Math.min(2,devicePixelRatio||1,Math.max(1,5120/W));const s=(place&&place.shape)||'wide',z=Math.max(.74,Math.min(1.15,H/1000));PW=Math.round(WIDTH[s]*z);PH=Math.round(PW*RATIO[s]);U=PW/WIDTH[s];K=U*(s==='wide'?.66:.56);HD=Math.round(168*K);FT=Math.round(26*U);LH=Math.round(Math.max(76,Math.min(128,H*.115)));
  cv.width=Math.round(W*DPR);cv.height=Math.round(H*DPR);T0=place&&place.view==='library'&&place.crumbs.length?126:76;const tw=Math.min(640,Math.round(PW*DPR)),key=tw+s;if(key!==size.k){size.k=key;TW=tw;dropAll()}heads.clear();line();plan();wake()}
function dropAll(){pics.clear();asked.clear();for(const j of jobs)if(j.bmp)j.bmp.close();jobs.length=0}
// Titles stand in straight rows and columns that fill the width; more width means more in a row, never bigger ones.
function plan(){const edge=Math.max(26,W*.02),gap=26*U,room=W-edge*2;cols=Math.max(1,Math.floor((room+gap)/(PW+gap)));const few=pool.length<cols;CX=few?PW+gap*2:room/cols;X0=few?W/2-(pool.length-1)*CX/2:edge+CX/2;CY=HD+PH+FT+Math.round(18*U);rowsN=Math.ceil(pool.length/cols);floorY=H-74-LH*.62;maxY=Math.max(0,T0+14+rowsN*CY-floorY+30);Y=Math.max(0,Math.min(maxY,Y))}
const hop=(id,v)=>{let s=spr.get(id);if(!s)spr.set(id,s={y:1,v:0});s.v=Math.max(-4.5,Math.min(3,s.v-v))};
function layout(){cells=[];const a=Math.max(0,Math.floor((Y-T0-14)/CY)),b=Math.min(rowsN-1,Math.ceil((Y+floorY-T0+60)/CY));for(let r=a;r<=b;r++)for(let i=0;i<cols;i++){const n=r*cols+i,it=pool[n];if(!it)break;cells.push({n,r,i,it,x:X0+i*CX,y:T0+14+r*CY-Y+HD,f:0})}}   // y: the top of the sign
// One title: its monster behind a sign with the cover. Made once without the cover, which is painted onto the sign when it comes.
const PAD=()=>16*U;
function make(it){const q=TW/PW,p=PAD(),c=document.createElement('canvas');c.width=Math.ceil((PW+p*2)*q);c.height=Math.ceil((HD+PH+FT+p)*q);const x=c.getContext('2d'),m=monster(it.t);x.setTransform(q,0,0,q,p*q,0);x.lineCap=x.lineJoin='round';
  for(const [w,col] of [[19,RIM],[9,EDGE]]){x.lineWidth=w*U;x.strokeStyle=col;x.beginPath();for(const s of [-1,1]){x.moveTo(PW/2+s*26*U,HD+PH);x.lineTo(PW/2+s*26*U,HD+PH+FT-9*U);x.lineTo(PW/2+s*42*U,HD+PH+FT-9*U)}x.stroke()}
  x.save();x.translate(PW/2-100*K,2*U);x.scale(K,K);drawMonster(x,m,'M40 128Q14 124 14 150M160 128q26-4 26 22');x.restore();
  const box=(g,col)=>{x.fillStyle=col;x.beginPath();x.roundRect(-g,HD-g,PW+g*2,PH+g*2,(13*U)+g);x.fill()};box(12*U,RIM);box(7*U,EDGE);face0(x,m);hands(x,m);return{c,m,q,at:time,full:false,used:frameNo}}
function face0(x,m){x.save();x.beginPath();x.roundRect(0,HD,PW,PH,13*U);x.clip();x.fillStyle=m.d;x.fillRect(0,HD,PW,PH);x.fillStyle=EDGE;for(let i=-1;i<2;i++){x.beginPath();x.arc(PW/2+i*26*U,HD+PH/2,7*U,0,7);x.fill()}x.restore()}
function hands(x,m){x.lineWidth=5*U;x.strokeStyle=EDGE;x.fillStyle=m.c;for(const s of [-1,1])for(let i=-1;i<2;i++){x.beginPath();x.roundRect(PW/2+s*86*K+i*10*U-5.5*U,HD-15*U,11*U,24*U,5.5*U);x.fill();x.stroke()}}
function fill(p,it,bmp){const x=p.c.getContext('2d'),q=p.q;x.save();x.setTransform(1,0,0,1,Math.round(PAD()*q),Math.round(HD*q));x.beginPath();x.roundRect(0,0,TW,PH*q,13*U*q);x.clip();paint(x,TW,Math.round(PH*q),it,bmp);x.restore();x.setTransform(q,0,0,q,PAD()*q,0);hands(x,p.m);p.full=true}
function feed(){const t0=performance.now(),quick=()=>performance.now()-t0<5;for(let i=0;i<4&&jobs.length&&(!i||quick());i++){const j=jobs.shift(),k=j.it.k;asked.delete(k);let p=pics.get(k);if(!p)pics.set(k,p=make(j.it));if(j.bmp||!p.full)fill(p,j.it,j.bmp);if(j.bmp){j.bmp.close();hop(k,1.6)}else bare.add(k)}
  for(const c of cells){if(!quick())break;if(!pics.has(c.it.k))pics.set(c.it.k,make(c.it))}
  if(Math.abs(vy)>2600||asked.size>40)return;const want=[];for(const c of cells){const k=c.it.k,p=pics.get(k);if((p&&p.full)||asked.has(k))continue;if(!c.it.c||bare.has(k)){if(jobs.length<80){asked.add(k);jobs.push({it:c.it,bmp:null})}continue}want.push(k);asked.add(k);if(want.length>=24)break}if(want.length)send('covers',{ks:want,w:TW});
  const cap=Math.max(120,Math.round(cells.length*2.2));if(pics.size>cap){const old=[...pics].sort((a,b)=>a[1].used-b[1].used);for(const [k,v] of old.slice(0,pics.size-cap)){if(v.used>=frameNo-1)break;pics.delete(k)}}}

let over=null,sel='',ptr=null,quietPtr=-1e6,drag=null,moved=0,raf=0,last=0,secAt=0,secN=0,fps;
const canRun=()=>wallOn()&&shown&&!sheet&&!covered;
const wake=()=>{if(!raf&&canRun()){last=0;raf=requestAnimationFrame(tick)}};
const SKY=()=>light?['#ffc8dc','#ffb3cf','#ff7fa9']:['#171026','#1d1431','#2f1f56'];
const wink=(t,s)=>!still()&&(t+s)%5.3<.13;
function drawCell(x,c,s){const p=pics.get(c.it.k);if(!p)return false;p.used=frameNo;const sp=spr.get(c.it.k);let y=sp?sp.y:1,busy=false;const t=s?9:(time-Math.max(dealt+(c.i/cols*.35+(c.y/H)*.25),p.at))/.42;if(t<1){busy=true;const e=Math.max(0,t);y*=e<=0?.01:1+2.7*Math.pow(e-1,3)+1.7*Math.pow(e-1,2)}
  const z=1+c.f*.06,by=c.y+PH+FT,k=DPR;x.setTransform(k*z*(2-y),0,0,k*z*y,c.x*k,by*k);const pd=PAD(),w=PW+pd*2,h=HD+PH+FT+pd;x.drawImage(p.c,-PW/2-pd,-(HD+PH+FT),w,h);
  if(c.f>.02){x.globalAlpha=c.f;x.strokeStyle='#ffe14d';x.lineWidth=6*U;x.beginPath();x.roundRect(-PW/2-7*U,-(PH+FT)-7*U,PW+14*U,PH+14*U,19*U);x.stroke();x.globalAlpha=1}
  if(y>.5){const X=ex,Yy=ey;ex=(ex-c.x)/(z*(2-y));ey=(ey-by)/(z*y);look(x,p.m.e,p.m.c,-100*K,-(HD+PH+FT)+2*U,K,wink(time,p.m.t));ex=X;ey=Yy}return busy}
function drawTeam(x,s,dt){const [,,hill]=SKY();x.setTransform(DPR,0,0,DPR,0,0);const hy=H-74-LH*.3;x.fillStyle=light?'#ffffff':'#4d3a78';const curve=o=>{x.beginPath();x.moveTo(0,H);x.lineTo(0,hy+o);x.quadraticCurveTo(W/2,hy-LH*.34+o,W,hy+o);x.lineTo(W,H);x.fill()};curve(-5);x.fillStyle=hill;curve(0);
  let busy=false;for(const t of team){const f=head(t.n),to=t.on?1:overBtn===t.n?.8:.42;if(s)t.h=to;else{t.v+=((to-t.h)*190-t.v*13)*dt;t.h+=t.v*dt;if(Math.abs(to-t.h)+Math.abs(t.v)>.01)busy=true}if(!f.ok)continue;const k=Math.min(LH/300,(t.wd+4)/330),lh=k*300,sw=s?0:Math.sin(time*2.1+t.x)*.02,base=t.top+8+(1-t.h)*lh*.5;x.save();x.setTransform(DPR,0,0,DPR,0,0);x.beginPath();x.rect(0,0,W,t.top+22);x.clip();
    x.setTransform(DPR,0,0,DPR,t.x*DPR,base*DPR);x.rotate(sw);x.globalAlpha=t.off?.45:1;x.drawImage(f.c,-180*k,-330*k,360*k,420*k);const X=ex,Yy=ey;ex-=t.x;ey-=base;look(x,f.e,f.col,-160*k,-330*k,k,wink(time,t.x%5));ex=X;ey=Yy;x.restore()}return busy}
function tick(now){raf=0;if(!canRun())return;const dt=last?Math.min(.033,(now-last)/1000):.016;if(!last){secAt=now;secN=0}last=now;time+=dt;frameNo++;secN++;if(now-secAt>=1000){fps=secN*1000/(now-secAt);secAt=now;secN=0}
  const s=still();if(!drag){Y+=vy*dt;vy*=Math.pow(.02,dt);if(Math.abs(vy)<4)vy=0;if(Y<0||Y>maxY){Y=Math.max(0,Math.min(maxY,Y));vy=0}}
  layout();feed();if(ptr&&!drag)point();
  let tx=ptr?ptr.x:ex,ty=ptr?ptr.y:ey;if(!s&&now-quietPtr>3500){tx=W*(.5+.42*Math.cos(time/1.5));ty=H*(.45+.35*Math.sin(time/1.1))}const e=s?1:1-Math.pow(.0008,dt);ex+=(tx-ex)*e;ey+=(ty-ey)*e;
  let busy=false;for(const [k,p] of spr){if(s){spr.delete(k);continue}for(let i=0;i<2;i++){p.v+=((1-p.y)*260-p.v*9)*dt/2;p.y=Math.max(.72,Math.min(1.22,p.y+p.v*dt/2))}if(Math.abs(p.y-1)+Math.abs(p.v)<.01)spr.delete(k);else busy=true}
  const x=x2,[bg,dot]=SKY();x.setTransform(DPR,0,0,DPR,0,0);x.fillStyle=bg;x.fillRect(0,0,W,H);x.fillStyle=dot;x.beginPath();const g=170,oy=-mod(Y*.4,g*2);for(let r=0;r*g+oy<H+g;r++)for(let q=(r%2)*g;q<W+g;q+=g*2){x.moveTo(q+46,r*g+oy);x.arc(q,r*g+oy,46,0,7)}x.fill();
  const top=[];for(const c of cells){const to=(over&&over.n===c.n&&!drag)||sel===c.n?1:0;let f=lifts.get(c.n)||0;if(f||to){f=s?to:f+(to-f)*Math.min(1,dt*14);if(!to&&f<.01)lifts.delete(c.n);else lifts.set(c.n,f);if(Math.abs(to-f)>.01)busy=true}c.f=f;if(f>.01)top.push(c);else busy=drawCell(x,c,s)||busy}for(const c of top)busy=drawCell(x,c,s)||busy;
  busy=drawTeam(x,s,dt)||busy;if(maxY>0){const [y,h]=thumb();x.setTransform(DPR,0,0,DPR,0,0);x.fillStyle=light?'#1c1230':'#ffe14d';x.beginPath();x.roundRect(W-13,y,7,h,4);x.fill()}
  const poor=cells.some(c=>!pics.has(c.it.k));if(!s||busy||drag||vy||jobs.length||poor)raf=requestAnimationFrame(tick);else{fps=undefined;last=0}}
const lifts=new Map(),track=()=>[T0,floorY-T0-10],thumb=()=>{const [a,l]=track(),h=Math.max(44,l*(floorY-T0)/(maxY+floorY-T0));return [a+(l-h)*Y/maxY,h]};
setInterval(()=>{send('beat',fps===undefined||!raf?{}:{fps:Math.round(fps)});fps=undefined},1000);
function pick(px,py){if(py>floorY+LH*.3||py<T0-10)return null;return cells.find(c=>Math.abs(px-c.x)<=PW/2+8*U&&py>=c.y-8*U&&py<=c.y+PH+8*U)||cells.find(c=>Math.abs(px-c.x)<=70*K&&py>=c.y-HD*.8&&py<c.y)||null}
function point(){const o=pick(ptr.x,ptr.y);if((o&&o.n)!==(over&&over.n)){if(o&&!still())hop(o.it.k,3.2);cv.classList.toggle('on',!!o)}over=o;label(o&&o.it,ptr.x,ptr.y)}
cv.onpointerdown=e=>{if(e.button)return;const bar=maxY>0&&e.clientX>W-24;drag={y:e.clientY,t:performance.now(),bar};moved=bar?99:0;cv.classList.add('d');cv.setPointerCapture(e.pointerId);if(bar)toBar(e.clientY);wake()};
const toBar=y=>{const [a,l]=track(),h=thumb()[1];vy=0;Y=Math.max(0,Math.min(maxY,(y-a-h/2)/(l-h)*maxY))};
cv.onpointermove=e=>{const now=performance.now();sel='';ptr={x:e.clientX,y:e.clientY};if(drag){if(drag.bar)toBar(e.clientY);else{const d=e.clientY-drag.y;moved+=Math.abs(d);if(moved>6){label(null);Y=Math.max(0,Math.min(maxY,Y-d));vy+=(-d/Math.max(.008,(now-drag.t)/1000)-vy)*.4}}drag.y=e.clientY;drag.t=now}wake()};
const drop=e=>{if(!drag)return;if(performance.now()-drag.t>90)vy=0;drag=null;cv.classList.remove('d');if(e&&moved<7){vy=0;const c=pick(e.clientX,e.clientY);if(c)openTitle(c.it,e.clientX,e.clientY)}wake()};
cv.onpointerup=drop;cv.onpointercancel=()=>drop();cv.onpointerleave=()=>{over=null;cv.classList.remove('on');label(null);wake()};
// Everybody looks at the pointer, wherever it is, also over the buttons.
addEventListener('pointermove',e=>{quietPtr=performance.now();if(e.target!==cv){ptr=null;ex+=(e.clientX-ex)*.5;ey+=(e.clientY-ey)*.5}if(sheet)peek(e.clientX,e.clientY);else wake()});
cv.addEventListener('wheel',e=>{e.preventDefault();sel='';if(still())Y=Math.max(0,Math.min(maxY,Y+e.deltaY*(e.deltaMode===1?33:1)));else vy=Math.max(-9000,Math.min(9000,vy+e.deltaY*(e.deltaMode===1?33:1)*4.2));wake()},{passive:false});
const btnOf=e=>{const b=e.target.closest('button');return b?(b.dataset.v==='sec'?WHERE[b.dataset.s]||'the '+b.dataset.s:'the '+b.dataset.v):''};
$('n').addEventListener('pointerover',e=>{overBtn=btnOf(e);wake()});$('n').addEventListener('pointerleave',()=>{overBtn='';wake()});$('n').addEventListener('scroll',()=>{line();wake()});

// ---------- The title page: the same monster looks over the top of the picture ----------
let gm=null;
function peek(x,y){if(!gm||!gm.c.isConnected)return;const r=gm.c.getBoundingClientRect(),q=gm.c.width/r.width,X=ex,Yy=ey;const g=gm.c.getContext('2d');g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,gm.c.width,gm.c.height);g.setTransform(2.8,0,0,2.8,20,10);drawMonster(g,gm.m,'M38 124Q8 112 12 74M162 124q30-12 26-50');g.setTransform(1,0,0,1,0,0);ex=(x-r.left)*q;ey=(y-r.top)*q;look(g,gm.m.e,gm.m.c,20,10,2.8,false);ex=X;ey=Yy}
new MutationObserver(()=>{const box=$('sheet').querySelector('.in');if(!box||!sheet){gm=null;return}if(box.querySelector('.gm'))return;const c=document.createElement('canvas');c.className='gm';c.width=600;c.height=440;c.setAttribute('aria-hidden','true');box.prepend(c);gm={c,m:monster(sheet.it.t)};peek(W*.75,H*.35)}).observe($('sheet'),{childList:true});

// ---------- What the shared part asks of a stage ----------
function paintMode(){document.documentElement.classList.toggle('light',light);wake()}
function stageStart(){return !!(x2&&x2.roundRect)}
const stageKeep=()=>({}),stageRestore=()=>{};
function stageBars(){document.documentElement.classList.toggle('has-crumbs',!$('crumbs').hidden);line()}
const stageWants=(k,bmp)=>asked.has(k)&&bmp.width===TW;
function stagePic(k,bmp){if(!asked.has(k))return false;const it=pool.find(r=>r.k===k);if(it&&jobs.length<200)jobs.push({it,bmp});else{asked.delete(k);if(bmp)bmp.close()}wake();return true}
const stageSpot=()=>Y/CY,stageDrop=()=>dropAll();
function stageGo(s){Y=Math.max(0,Math.min(maxY,s*CY));vy=0}
function stageLeave(){label(null);over=null;cv.classList.remove('on')}
function stagePool(reset){if(reset){label(null);Y=vy=0;over=null;sel='';spr.clear();lifts.clear();dealt=time;size()}else plan()}
function stageShow(on){cv.hidden=!on;document.body.classList.toggle('off',!on);if(on)line()}
function stageKey(k){if(!pool.length)return;const go=y=>{Y=Math.max(0,Math.min(maxY,y));vy=0;sel='';wake();return true},page=Math.max(CY,Math.floor((floorY-T0)/CY)*CY);if(k==='PageDown')return go(Y+page);if(k==='PageUp')return go(Y-page);if(k==='Home')return go(0);if(k==='End')return go(maxY);
  if(k==='Enter'&&sel!==''){layout();const c=cells.find(q=>q.n===sel);if(c){openTitle(c.it,c.x,c.y+PH/2);return true}return}const d={ArrowLeft:-1,ArrowRight:1,ArrowUp:-cols,ArrowDown:cols}[k];if(!d)return;layout();
  let n=sel===''?(cells.find(c=>c.y-HD>T0-20)||cells[0]||{n:0}).n:sel+d;if(n<0||n>=pool.length){if(sel===''||Math.abs(d)===1||n<0)return true;n=pool.length-1}sel=n;ptr=null;over=null;vy=0;const y=T0+14+Math.floor(n/cols)*CY;if(y-Y<T0)Y=Math.max(0,y-T0-14);if(y+CY-Y>floorY)Y=Math.min(maxY,y+CY-floorY+10);
  layout();const c=cells.find(q=>q.n===n);if(c){if(!still())hop(c.it.k,3.2);label(c.it,c.x-60,c.y+PH-10);ex=c.x;ey=c.y;quietPtr=performance.now()}wake();return true}
