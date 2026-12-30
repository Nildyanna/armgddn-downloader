/*COMMON*/
{const add=(l,n,s,c)=>Object.assign(TX[l],{Stage:n,'The stage ran slowly on this PC, so here is the list.':s,'This PC cannot draw the stage.':c});
add('de','Bühne','Die Bühne lief auf diesem PC langsam, daher die Liste.','Dieser PC kann die Bühne nicht darstellen.');
add('es','Escenario','El escenario iba lento en este PC, así que aquí está la lista.','Este PC no puede mostrar el escenario.');
add('fr','Scène','La scène était lente sur ce PC, voici donc la liste.','Ce PC ne peut pas afficher la scène.');
add('pt-BR','Palco','O palco ficou lento neste PC, então aqui está a lista.','Este PC não consegue mostrar o palco.');
add('ru','Сцена','Сцена работала медленно на этом ПК, поэтому показан список.','Этот ПК не может показать сцену.')}
const STAGE={name:'Stage',slow:'The stage ran slowly on this PC, so here is the list.',none:'This PC cannot draw the stage.'};
face='400';faceSize=.19;fam='Limelight';INK.splice(0,INK.length,['#f2b632','#2a0c14'],['#ff8a73','#2a0c14'],['#9fd8c4','#14302c'],['#a3142f','#ffe9c9'],['#ffe9c9','#7d1128'],['#37368f','#ffd166'],['#f7a8c4','#4a1230'],['#2b7480','#fff0b8']);
const cv=$('c'),x2=cv.getContext('2d'),gv=$('g'),g2=gv.getContext('2d',{alpha:false}),rv=$('ring'),r2=rv.getContext('2d');let W=1,H=1,DPR=1,time=0;

// ---------- The scenery: one paper scene for each section, painted twice: by day and by night. The lantern shows the other one. ----------
// s sky, rays, sun; h hills and trees from far to near; o what stands on the hill.
const SCENE={home:{s:['#ffc58a','#ffb06b','#fff0c4'],h:['#4d9bb8','#2f7597','#1f4f75','#12304f'],o:'ship'},pc:{s:['#ffb199','#ff8a73','#ffd6a0'],h:['#c9566b','#8f3558','#5b2348','#36163a'],o:'castle'},vr:{s:['#8f7bea','#7a63da','#ffd166'],h:['#6a4cc0','#50349b','#38246f','#1f1444'],o:'rocket'},apps:{s:['#9adcd0','#74c7bd','#fff0b8'],h:['#3f9c98','#2b7480','#1e5265','#12324a'],o:'clock'},models:{s:['#ffe08a','#ffcf5c','#fff6d6'],h:['#f08a4b','#d9643a','#a8412f','#5e2226'],o:'crane'},
music:{s:['#f7a8c4','#ee86ad','#ffe3ec'],h:['#b04a8c','#7f3479','#552562','#2f1743'],o:'gramo'},comics:{s:['#a6d9f7','#83c6ee','#fffbe0'],h:['#5fae7b','#3f8c68','#2a6757','#173f3e'],o:'balloon'},test:{s:['#d9ec9c','#c3dd78','#fffbe0'],h:['#8bb04a','#5f8a3f','#3f6636','#24422c'],o:'flask'}};
const NIGHT={s:['#0b1026','#10183a','#e9f5ff'],h:['#1b2a5c','#16224d','#101a3f','#080c1e']},WHERE={'PC Games':'pc','PCVR Games':'vr','Pirated PC Apps':'apps','3D Printer Models':'models',Testing:'test',Music:'music',Comics:'comics'};
const cog=(x,y,r,f,h)=>{let d='';for(let i=0;i<24;i++){const a=i*Math.PI/12,q=i%2?r:r*1.2,b=a+Math.PI/12;d+=`${i?'L':'M'}${x+Math.cos(a)*q} ${y+Math.sin(a)*q}L${x+Math.cos(b)*q} ${y+Math.sin(b)*q}`}return `<path d="${d}Z" fill="${f}"/><circle cx="${x}" cy="${y}" r="${r*.35}" fill="${h}"/>`};
const GLOW='#7dffd0',LAMP='#ffd23f';
const THING={
castle:(c,n)=>`<path d="M560 700V470h40v-34h36v34h36v-34h36v34h20V330l70-110 70 110v140h24v-34h36v34h36v-34h36v34h40v230Z" fill="${c[0]}"/><path d="M700 330l98-128 98 128ZM548 470l70-96 70 96ZM920 470l70-96 70 96Z" fill="${c[1]}"/><path d="M750 700V600a50 50 0 01100 0v100ZM775 400a24 30 0 0148 0v44h-48ZM600 540h34v54h-34ZM970 540h34v54h-34Z" fill="${n?LAMP:c[2]}"/><path d="M797 202v-58l62 22-62 20" fill="${c[3]}"/>${n?`<g fill="${GLOW}"><circle cx="783" cy="642" r="9"/><circle cx="817" cy="642" r="9"/><path d="M782 664h36l-6 12-6-8-6 8-6-8-6 8Z"/></g>`:''}`,
rocket:(c,n)=>`<g transform="translate(0 46) rotate(10 800 450)"><path d="M800 170c84 90 96 250 60 400H740c-36-150-24-310 60-400Z" fill="${c[0]}"/><path d="M800 170c44 46 68 106 77 170H723c9-64 33-124 77-170ZM738 470l-78 120 84 6ZM862 470l78 120-84 6Z" fill="${c[1]}"/><circle cx="800" cy="410" r="42" fill="${c[2]}"/><circle cx="800" cy="410" r="28" fill="${n?GLOW:'#9be0ff'}"/>${n?'<g fill="#0b1026"><circle cx="790" cy="406" r="6"/><circle cx="811" cy="406" r="6"/></g>':''}<path d="M752 584h96l-20 60-14-24-14 66-14-66-14 24Z" fill="#ffd166"/></g>`,
clock:(c,n)=>cog(600,560,92,c[1],c[3])+cog(1010,580,110,c[0],c[3])+`<path d="M690 700V330l110-130 110 130v370Z" fill="${c[2]}"/><path d="M670 340l130-160 130 160Z" fill="${c[3]}"/><circle cx="800" cy="420" r="78" fill="${n?GLOW:'#fff0b8'}"/><path d="M800 420V366M800 420l38 24" stroke="${c[3]}" stroke-width="11" stroke-linecap="round"/><path d="M764 700V610a36 36 0 0172 0v90Z" fill="${n?LAMP:c[0]}"/>`,
crane:(c,n)=>`<g transform="translate(0 150)"><path d="M800 520L560 250l300 160Z" fill="${n?c[1]:'#fff6d6'}"/><path d="M800 520l60-110 190-190-90 270Z" fill="${n?GLOW:'#ffd9b0'}"/><path d="M800 520l160-30-60 90Z" fill="${c[1]}"/><path d="M960 490l240-150-300 240Z" fill="${c[0]}"/><path d="M800 520L540 520l-90-60 60 100 390 20Z" fill="${n?c[2]:'#fff1c4'}"/><path d="M450 460l-74 40 98 0Z" fill="${c[2]}"/>${n?'<circle cx="462" cy="484" r="7" fill="#ff3b6b"/>':''}</g>`,
gramo:(c,n)=>`<path d="M620 690v-80h330v80Z" fill="${c[2]}"/><path d="M596 684h378v24H596Z" fill="${c[3]}"/><ellipse cx="785" cy="606" rx="140" ry="22" fill="${c[3]}"/><path d="M900 600c70-60 40-130-30-170l24-30c100 50 130 160 40 220Z" fill="${c[1]}"/><path d="M890 440C790 430 640 380 560 210c130-60 330-40 420 60-10 70-40 130-90 170Z" fill="${n?'#b8891f':'#f2b632'}"/><path d="M560 210c130-60 330-40 420 60-120 40-320 30-420-60Z" fill="${n?GLOW:'#c98a1a'}"/>`,
balloon:(c,n)=>`<path d="M800 130c130 0 200 90 200 190 0 110-110 190-150 240H750c-40-50-150-130-150-240 0-100 70-190 200-190Z" fill="${n?'#b8433f':'#ff7f6a'}"/><path d="M800 130c60 40 80 110 80 190 0 110-40 190-52 240h-56c-12-50-52-130-52-240 0-80 20-150 80-190Z" fill="${n?GLOW:'#fffbe0'}"/><path d="M756 560l10 60M844 560l-10 60" stroke="${c[3]}" stroke-width="7"/><path d="M748 618h104l-14 70h-76Z" fill="#a8683f"/>${n?'<g fill="#0b1026"><circle cx="776" cy="340" r="15"/><circle cx="826" cy="340" r="15"/><path d="M770 386h62l-10 22-10-14-11 14-10-14-11 14Z"/></g>':''}`,
ship:(c,n)=>`<path d="M640 560V200M800 570V130M960 560V210" stroke="${c[3]}" stroke-width="14"/><path d="M650 240q110 50 100 190H650ZM810 170q130 70 118 270H810ZM970 250q100 50 92 180h-92Z" fill="${n?'#3f63c4':'#fff6e0'}"/><path d="M632 240q-70 80-76 190h76ZM790 170q-80 110-84 270h84Z" fill="${n?'#2c4a9a':'#ffd9a8'}"/><path d="M800 130l64 20-64 22Z" fill="#ff7f6a"/><path d="M500 520h640q-20 150-130 180H620Q520 660 500 520Z" fill="${c[3]}"/><path d="M500 520h640l-5 36H505Z" fill="${c[1]}"/><g fill="${n?LAMP:'#ffe08a'}"><circle cx="640" cy="614" r="17"/><circle cx="740" cy="622" r="17"/><circle cx="840" cy="624" r="17"/><circle cx="940" cy="616" r="17"/></g>`,
flask:(c,n)=>`<path d="M740 170h120v40h-20v150l150 250q30 88-60 90H670q-90-2-60-90l150-250V210h-20Z" fill="${n?'#2c4a9a':'#f4fbff'}"/><path d="M716 470h168l92 152q12 50-46 54H670q-58-4-46-54Z" fill="${n?GLOW:'#7fc23f'}"/><g fill="${n?'#0b1026':'#e4f7b8'}"><circle cx="740" cy="590" r="24"/><circle cx="820" cy="540" r="16"/><circle cx="870" cy="620" r="19"/></g><path d="M726 170h148v26H726Z" fill="${c[3]}"/><g fill="${n?GLOW:'#7fc23f'}"><circle cx="820" cy="118" r="18"/><circle cx="776" cy="78" r="12"/></g>`};
const hills=(y,a,f,ph,w)=>{const p=new Path2D();p.moveTo(-160,1000);p.lineTo(-160,y);for(let i=-160;i<=w+160;i+=80)p.quadraticCurveTo(i+40,y-a*(1+Math.sin(i*f+ph)),i+80,y-a*.5*Math.sin((i+80)*f*1.7+ph));p.lineTo(w+320,1000);p.closePath();return p};
const wood=(y,step,h,sd,w)=>{const p=new Path2D();let i=0;for(let q=-160;q<w+160;q+=step,i++){const a=q+((i*37+sd)%30),k=h*(.7+((i*53+sd)%50)/90);let X=a,Y=y;p.moveTo(X,Y);for(const [dx,dy] of [[.3,-.45],[-.12,0],[.24,-.38],[-.1,0],[.2,-.35],[.2,.35],[-.1,0],[.24,.38],[-.12,0],[.3,.45]]){X+=dx*k;Y+=dy*k;p.lineTo(X,Y)}p.closePath()}p.rect(-200,y-3,w+400,400);return p};
const wedge=new Path2D();for(let i=0;i<18;i++){const a=i*Math.PI/9;wedge.moveTo(0,0);wedge.lineTo(4000*Math.cos(a),4000*Math.sin(a));wedge.lineTo(4000*Math.cos(a+.17),4000*Math.sin(a+.17))}wedge.closePath();
const cloud=new Path2D('M12 60a40 40 0 0170-30 54 54 0 01100 10 34 34 0 0110 66H24a30 30 0 01-12-46Z');
// A paper layer is cut out once as a picture (only the strip that shows) and after that only slides; cutting it anew for every frame was slow.
let sid='',cut=null,dots=null,U=1,UW=1600,things=[null,null],nx=0,ny=0,lx=0,ly=0,seen=0;
const sceneOf=()=>place&&place.view==='library'?WHERE[place.section]||'home':'home';
// The scene is as high as the window and simply goes on further on a wide one: nothing is stretched.
function build(){sid=sceneOf();const i=Object.keys(SCENE).indexOf(sid);U=H/900;UW=W/U;const P=[[hills(690,64,.006,i,UW),545,820],[hills(770,40,.011,i*2+1,UW),675,880],[wood(842,108,120,i*9,UW),640,930],[wood(935,150,180,i*5+7,UW),655,930]],z=DPR*U;
  cut=[0,1].map(n=>P.map(([path,a,b],j)=>{const c=document.createElement('canvas');c.width=Math.ceil((UW+120)*z);c.height=Math.ceil((b-a)*z);const q=c.getContext('2d');q.setTransform(z,0,0,z,60*z,-a*z);q.save();q.translate(9,-8);q.fillStyle='#0003';q.fill(path);q.restore();q.fillStyle=(n?NIGHT:SCENE[sid]).h[j];q.fill(path);return{c,y:a,w:c.width/z,h:c.height/z}}));
  dots=new Path2D();for(let i=0;i<UW/16;i++){const x=(i*197.3)%UW,y=(i*83)%620,r=1.5+i%4*.8;dots.moveTo(x+r,y);dots.arc(x,y,r,0,7)}
  const q=Math.min(2,DPR)*U*.6;[0,1].forEach(n=>{const c=document.createElement('canvas');c.width=Math.ceil(900*q);c.height=Math.ceil(720*q);things[n]=c;const p=SCENE[sid],k=n?['#2c4a9a','#3f63c4','#1a2b5e','#0a1024']:[p.h[1],p.h[2],p.s[2],p.h[3]],im=new Image();im.onload=()=>{if(things[n]!==c)return;c.getContext('2d').drawImage(im,0,0,c.width,c.height);wake()};im.src='data:image/svg+xml,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="900" height="720" viewBox="350 0 900 720">${THING[p.o](k,n)}</svg>`)})}
// a..b, c..d is the part that shows (all of it, or the square round the lantern). Layers land on whole pixels: sharper, and much quicker to draw.
function scene(g,n,a=0,b=UW,c=0,d=900,px=0,py=0){const p=SCENE[sid],s=n?NIGHT.s:p.s,snap=v=>Math.round(v*DPR*U)/(DPR*U),at=(z,f)=>{g.save();g.translate(snap(-nx*z),snap(-ny*z*.4));f();g.restore()},cx=UW*.5,paper=(j,z)=>{const l=cut[n][j],q=DPR*U,dx=snap(-nx*z),dy=snap(-ny*z*.4),x0=Math.max(0,Math.floor((a-dx+60)*q)),x1=Math.min(l.c.width,Math.ceil((b-dx+60)*q)),y0=Math.max(0,Math.floor((c-dy-l.y)*q)),y1=Math.min(l.c.height,Math.ceil((d-dy-l.y)*q));if(x1<=x0||y1<=y0)return;
    g.save();g.setTransform(1,0,0,1,Math.round((dx-60)*q)-px,Math.round((dy+l.y)*q)-py);g.drawImage(l.c,x0,y0,x1-x0,y1-y0,x0,y0,x1-x0,y1-y0);g.restore()};
  g.fillStyle=s[0];g.fillRect(0,0,UW,900);g.save();g.translate(cx,560);g.rotate(still()?0:time*.05);g.fillStyle=s[1];g.fill(wedge);g.restore();
  at(8,()=>{if(n){g.fillStyle='#e9f5ff';g.fill(dots)}g.fillStyle=s[2];g.beginPath();if(n){g.arc(cx+330,520,86,.529,4.74);g.arc(cx+366,500,74,4.242,1.027,true)}else g.arc(cx+330,520,112,0,7);g.fill()});
  at(12,()=>{g.fillStyle=n?'#1a2b5e':'#fff';for(let i=0,q=70;q<UW;q+=470,i++){g.save();g.translate(q,520+(i%3)*46);g.scale(1-i%2*.3,1-i%2*.3);g.fill(cloud);g.restore()}});
  paper(0,16);paper(1,26);
  at(38,()=>{const w=900*.6,b=still()?0:Math.sin(time*.7)*4;g.drawImage(things[n],cx-w/2,330+b,w,720*.6)});
  paper(2,58);paper(3,92);at(92,()=>{if(n){g.fillStyle=LAMP;for(let q=70,i=0;q<UW;q+=190,i++){if(!still()&&(time+i*1.7)%6<.16)continue;const y=808+(i%3)*14;g.beginPath();g.arc(q,y,5.5,0,7);g.arc(q+21,y,5.5,0,7);g.fill()}}})}
const RING=132;
// The backdrop moves slowly, so every third frame is enough for it; the lantern is a small picture of its own and is new in every frame.
let turnNo=0,ringPx=0;
function drawScene(all){if(sceneOf()!==sid){build();all=true}const k=DPR*U;if(all||turnNo++%3===0){g2.setTransform(k,0,0,k,0,0);scene(g2,light?0:1)}
  const r=RING*Math.max(.9,Math.min(1.15,H/1000))/U,o=r+9/U,n=Math.ceil(o*2*k)+2;if(n!==ringPx){ringPx=n;rv.width=rv.height=n;rv.style.width=rv.style.height=n/DPR+'px'}const px=Math.round(lx*DPR-n/2),py=Math.round(ly*DPR-n/2),X=lx/U,Y=ly/U,g=r2;
  g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,n,n);g.setTransform(k,0,0,k,-px,-py);g.save();g.beginPath();g.arc(X,Y,r,0,7);g.clip();scene(g,light?1:0,X-r,X+r,Y-r,Y+r,px,py);g.restore();g.lineWidth=13/U;g.strokeStyle='#8a5a0a';g.beginPath();g.arc(X,Y,r,0,7);g.stroke();g.lineWidth=8/U;g.strokeStyle='#f2b632';g.stroke();rv.style.transform=`translate(${px/DPR}px,${py/DPR}px)`}

// ---------- The tags: paper cards on strings, in rows along rails. Going on moves the rails sideways and the tags swing. ----------
const WIDTH={wide:292,square:190,tall:176};let PW=1,PH=1,TW=300,SX=1,SY=1,T0=130,CW=80,rowsN=1,colsN=1,loop=false,X=0,vx=0,was=0,cells=[],dealt=-9;
const pics=new Map(),asked=new Set(),bare=new Set(),jobs=[],swing=new Map();let frameNo=0,back=null,backL=null;
function size(){W=Math.max(1,innerWidth);H=Math.max(1,innerHeight);DPR=Math.min(2,devicePixelRatio||1,Math.max(1,5120/W));const s=(place&&place.shape)||'wide',k=Math.max(.74,Math.min(1.15,H/1000));PW=Math.round(WIDTH[s]*k);PH=Math.round(PW*RATIO[s]);SX=Math.round(PW*1.16);SY=PH+Math.round(62*k);CW=Math.round(Math.max(26,Math.min(120,W*.035)));T0=place&&place.view==='library'&&place.crumbs.length?152:108;
  rowsN=Math.max(1,Math.floor((H*(s==='wide'?.7:.76)-T0+20)/SY));document.documentElement.style.setProperty('--cw',CW+'px');const tw=Math.min(640,Math.round(PW*DPR));if(tw!==TW||!back){TW=tw;dropAll();backL=null}else if(back.height!==Math.round(TW*PH/PW)+pad()*2){dropAll();backL=null}
  for(const c of [cv,gv]){c.width=Math.round(W*DPR);c.height=Math.round(H*DPR)}turnNo=0;if(!seen){lx=W*.62;ly=H*.72}build();plan();wake()}
const pad=()=>Math.round(TW*.034);
function dropAll(){pics.clear();asked.clear();for(const j of jobs)if(j.bmp)j.bmp.close();jobs.length=0}
// One tag: the cover on cream card with cut corners and a flat shadow, all in one picture.
function card(fill){const b=pad(),w=TW+b*2,h=Math.round(TW*PH/PW)+b*2,c=document.createElement('canvas');c.width=w+b;c.height=h+b;const q=c.getContext('2d'),k=b*2.4,shape=()=>{q.beginPath();q.moveTo(k,0);q.lineTo(w-k,0);q.lineTo(w,k);q.lineTo(w,h);q.lineTo(0,h);q.lineTo(0,k);q.closePath()};q.save();q.translate(b,b);q.fillStyle='#0005';shape();q.fill();q.restore();q.fillStyle='#ffe9c9';shape();q.fill();q.save();shape();q.clip();q.translate(b,b);q.beginPath();q.rect(0,0,TW,h-b*2);q.clip();fill(q,TW,h-b*2);q.restore();return c}
function makeBack(){backL=light;back=card((q,w,h)=>{q.fillStyle=light?'#c21f3c':'#6d0f24';q.fillRect(0,0,w,h);q.fillStyle=light?'#a3142f':'#560a1b';const s=h/5;for(let y=0;y<6;y++)for(let i=0;i<w/s+1;i++)if((i+y)%2){q.beginPath();q.moveTo(i*s,y*s-s/2);q.lineTo(i*s+s/2,y*s);q.lineTo(i*s,y*s+s/2);q.lineTo(i*s-s/2,y*s);q.fill()}})}
function hang(it,bmp){pics.set(it.k,{c:card((q,w,h)=>paint(q,w,h,it,bmp)),at:time,used:frameNo})}
function feed(){const t0=performance.now();for(let i=0;i<3&&jobs.length&&(!i||performance.now()-t0<4);i++){const j=jobs.shift();asked.delete(j.it.k);if(j.bmp||!pics.has(j.it.k))hang(j.it,j.bmp);if(j.bmp)j.bmp.close();else bare.add(j.it.k)}
  if(Math.abs(vx)>2600||asked.size>40)return;const want=[];for(const c of cells){const k=c.it.k;if(pics.has(k)||asked.has(k))continue;if(!c.it.c||bare.has(k)){if(jobs.length<60){asked.add(k);jobs.push({it:c.it,bmp:null})}continue}want.push(k);asked.add(k);if(want.length>=24)break}if(want.length)send('covers',{ks:want,w:TW});
  const cap=Math.max(120,Math.round(cells.length*2.2));if(pics.size>cap){const old=[...pics].sort((a,b)=>a[1].used-b[1].used);for(const [k,v] of old.slice(0,pics.size-cap)){if(v.used>=frameNo-1)break;pics.delete(k)}}}
// Titles run down the rails and then to the right. More than fit: the rails go round. Fewer: they hang in the middle, standing still.
function plan(){colsN=Math.ceil(pool.length/rowsN);loop=(colsN+1)*SX>W-CW*2;if(!loop)X=vx=0}
function layout(){cells=[];const n=pool.length;if(!n)return;for(let r=0;r<rowsN;r++){
    if(!loop){const l=Math.ceil((n-r)/rowsN);for(let i=0;i<l;i++)put(i,r,W/2+(i-(colsN-1)/2)*SX,pool[i*rowsN+r]);continue}
    const x0=CW+30+PW/2,a=Math.floor((X-x0-PW)/SX),b=Math.ceil((X-x0+W+PW)/SX);for(let i=a;i<=b;i++){const it=pool[mod(i,colsN)*rowsN+r];if(it)put(i,r,x0+i*SX-X,it)}}}
const LEN=26;   // all strings the same, so every row hangs level
function put(i,r,x,it){const q=(time-dealt-r*.12)/.75,f=still()||q>=1?0:q<=0?1:Math.pow(1-q,3);const y=T0+r*SY-f*H*.8;cells.push({id:i+','+r,i,r,x,y,l:LEN*Math.max(.74,Math.min(1.15,H/1000)),it,a:0})}
// A tag is a damped pendulum, worked out in small fixed steps so that it can never shake itself up.
let left=0;
function swings(dt){const dv=vx-was;was=vx;left=Math.min(.1,left+dt);const n=Math.floor(left/.008);left-=n*.008;const live=new Set();for(const c of cells){live.add(c.id);let s=swing.get(c.id);if(!s)swing.set(c.id,s={a:0,v:0});s.v=Math.max(-1.8,Math.min(1.8,s.v+Math.max(-.5,Math.min(.5,dv*.0009))));for(let i=0;i<n;i++){s.v+=(-s.a*30-s.v*2.4)*.008;s.a+=s.v*.008}s.a=Math.max(-.3,Math.min(.3,s.a));c.a=Math.abs(s.a)<.0015&&Math.abs(s.v)<.004?0:s.a}for(const k of swing.keys())if(!live.has(k))swing.delete(k)}
let over=null,sel='',ptr=null,quietPtr=0,drag=null,moved=0,raf=0,last=0,secAt=0,secN=0,fps,lifts=new Map();
const canRun=()=>wallOn()&&shown&&!sheet&&!covered;
const wake=()=>{if(!raf&&canRun()){last=0;raf=requestAnimationFrame(tick)}};
function drawTags(s){const x=x2,k=DPR;let busy=false;x.setTransform(k,0,0,k,0,0);x.clearRect(0,0,W,H);if(!back||backL!==light)makeBack();const b=pad()/TW*PW,w=PW+b*3,h=back.height/back.width*w,rail=new Map();for(const c of cells)rail.set(c.r,c.y);
  for(const y of rail.values()){x.fillStyle='#0004';x.fillRect(0,y+4,W,6);x.fillStyle=light?'#8a5a0a':'#c08a2a';x.fillRect(0,y-3,W,6)}
  const one=c=>{const p=pics.get(c.it.k);if(p)p.used=frameNo;const f=lifts.get(c.id)||0;let turn=1,img=back;if(p){const t=s?1:(time-p.at)/.38;if(t<1){busy=true;turn=Math.max(.04,Math.abs(Math.cos(t*Math.PI)));img=t>.5?p.c:back}else img=p.c}
    x.setTransform(k,0,0,k,c.x*k,c.y*k);x.rotate(c.a);x.strokeStyle=light?'#2a0c14':'#ffe9c9';x.lineWidth=2;x.beginPath();x.moveTo(-PW*.3,c.l+2);x.lineTo(0,0);x.lineTo(PW*.3,c.l+2);x.stroke();x.fillStyle='#f2b632';x.beginPath();x.arc(0,0,5,0,7);x.fill();
    const z=1+f*.07;x.translate(0,c.l);x.scale(turn*z,z);x.drawImage(img,-PW/2-b,0,w,h);if(f>.02){x.globalAlpha=f;x.strokeStyle='#f2b632';x.lineWidth=5;x.strokeRect(-PW/2-b,0,PW+b*2,PH+b*2);x.globalAlpha=1}};
  const top=[];for(const c of cells){const to=(over&&over.id===c.id&&!drag)||sel===c.id?1:0;let f=lifts.get(c.id)||0;if(f||to){f=s?to:f+(to-f)*.22;if(!to&&f<.01)lifts.delete(c.id);else lifts.set(c.id,f);if(Math.abs(to-f)>.01)busy=true}if(f>.01)top.push(c);else one(c)}for(const c of top)one(c);return busy}
function tick(now){raf=0;if(!canRun())return;const dt=last?Math.min(.05,(now-last)/1000):.016;if(!last){secAt=now;secN=0}last=now;time+=dt;frameNo++;secN++;if(now-secAt>=1000){fps=secN*1000/(now-secAt);secAt=now;secN=0}
  const s=still(),drift=!s&&loop&&!drag&&!over&&!sel&&now-quietPtr>1500&&document.activeElement!==$('q');if(!drag){vx+=((drift?20:0)-vx)*(1-Math.pow(.035,dt));if(Math.abs(vx)<1&&!drift)vx=0;if(loop)X+=vx*dt;else vx=0}
  layout();if(s)for(const c of cells)c.a=0;else swings(dt);feed();if(ptr&&!drag)point();
  let tx=ptr?ptr.x:lx,ty=ptr?ptr.y:ly;if(!ptr&&!s&&(!seen||now-quietPtr>4000)){tx=W*(.5+.24*Math.cos(time/3.1));ty=H*(.7+.12*Math.sin(time/2.3))}const e=s?1:1-Math.pow(.0006,dt);lx+=(tx-lx)*e;ly+=(ty-ly)*e;const px=s?0:lx/W-.5,py=s?0:ly/H-.5;nx+=(px-nx)*e;ny+=(py-ny)*e;
  drawScene(s||last===0);
  const busy=drawTags(s);if(!s||busy||drag||vx||jobs.length)raf=requestAnimationFrame(tick);else{fps=undefined;last=0}}
setInterval(()=>{send('beat',fps===undefined||!raf?{}:{fps:Math.round(fps)});fps=undefined},1000);
const on=(c,px,py,m=0)=>{const dx=px-c.x,dy=py-c.y,ca=Math.cos(-c.a),sa=Math.sin(-c.a),u=dx*ca-dy*sa,v=dx*sa+dy*ca-c.l;return Math.abs(u)<=PW/2+8+m&&v>=-m&&v<=PH+16+m};
// The tag under the pointer keeps it a little past its edge, so a swinging tag does not flicker between on and off.
function pick(px,py){if(over){const c=cells.find(q=>q.id===over.id);if(c&&on(c,px,py,7))return c}return cells.find(c=>on(c,px,py))||null}
function point(){const o=py2(ptr);if((o&&o.id)!==(over&&over.id)){if(o&&!still()){const s=swing.get(o.id);if(s)s.v+=ptr.x<o.x?-.55:.55}over=o;cv.classList.toggle('on',!!o)}else over=o;label(o&&o.it,ptr.x,ptr.y)}
const py2=p=>pick(p.x,p.y);
cv.onpointerdown=e=>{if(e.button)return;drag=[e.clientX,performance.now()];moved=0;cv.classList.add('d');cv.setPointerCapture(e.pointerId);wake()};
cv.onpointermove=e=>{const now=performance.now();quietPtr=now;seen=1;sel='';ptr={x:e.clientX,y:e.clientY};if(drag){const dx=e.clientX-drag[0],d=Math.max(.008,(now-drag[1])/1000);moved+=Math.abs(dx);if(moved>6)label(null);if(loop){X-=dx;vx+=(-dx/d-vx)*.4}drag=[e.clientX,now]}wake()};
const drop=e=>{if(!drag)return;if(performance.now()-drag[1]>90)vx=0;drag=null;cv.classList.remove('d');if(e&&moved<7){vx=0;const c=pick(e.clientX,e.clientY);if(c)openTitle(c.it,e.clientX,e.clientY)}wake()};
cv.onpointerup=drop;cv.onpointercancel=()=>drop();cv.onpointerleave=()=>{ptr=over=null;cv.classList.remove('on');label(null);wake()};
cv.addEventListener('wheel',e=>{e.preventDefault();sel='';if(!loop)return;vx=Math.max(-7000,Math.min(7000,vx+(e.deltaY+e.deltaX)*(e.deltaMode===1?33:1)*5));quietPtr=performance.now();wake()},{passive:false});

// ---------- What the shared part asks of a stage ----------
let wasAt=null,opens=0;
// The curtain closes when you go somewhere else and opens on the new scene once its titles are here.
function curtain(shut){const c=document.body.classList;if(shut&&!still()&&wallOn()&&shown){clearTimeout(opens);opens=0;c.add('shut');return}if(!c.contains('shut')||opens)return;opens=setTimeout(()=>{opens=0;c.remove('shut');dealt=time;wake()},still()?0:400)}
function paintMode(){turnNo=0;document.documentElement.classList.toggle('light',light)}
function stageStart(){return !!(x2&&g2&&r2)}
const stageKeep=()=>({}),stageRestore=()=>{};
function stageBars(){document.documentElement.classList.toggle('has-crumbs',!$('crumbs').hidden)}
const stageWants=(k,bmp)=>asked.has(k)&&bmp.width===TW;
function stagePic(k,bmp){if(!asked.has(k))return false;const it=pool.find(r=>r.k===k);if(it&&jobs.length<200)jobs.push({it,bmp});else{asked.delete(k);if(bmp)bmp.close()}wake();return true}
const stageSpot=()=>X/SX,stageDrop=()=>dropAll();
function stageGo(s){if(loop)X=s*SX;vx=0}
function stageLeave(){label(null);over=null;cv.classList.remove('on')}
function stagePool(reset){if(reset){label(null);const k=placeKey(place);X=0;vx=still()?0:900;over=null;sel='';swing.clear();lifts.clear();if(k!==wasAt){wasAt=k;curtain(true)}else dealt=time;size()}else plan()}
function stageShow(v){cv.hidden=gv.hidden=rv.hidden=!v;document.body.classList.toggle('off',!v);if(!v)document.body.classList.remove('shut');if(rows||onlyFound||(place&&place.error))curtain(false)}
function stageKey(k){if(!pool.length)return;const step=f=>{sel='';if(!loop)return true;if(still())X+=f*SX;else vx=Math.sign(f)*Math.min(7000,Math.abs(f)*SX*3.4);quietPtr=performance.now();wake();return true};const fit=Math.max(1,Math.floor((W-CW*2)/SX)-1);if(k==='PageDown')return step(fit);if(k==='PageUp')return step(-fit);if(k==='Home'){X=vx=0;wake();return true}
  layout();let c=cells.find(q=>q.id===sel);if(k==='Enter'&&c){openTitle(c.it,c.x,c.y+c.l+PH/2);return true}const d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[k];if(!d)return;vx=0;was=0;quietPtr=performance.now();
  const near=(l,px)=>l.reduce((a,b)=>!a||Math.abs(b.x-px)<Math.abs(a.x-px)?b:a,null);if(!c)c=near(cells.filter(q=>q.r===0&&q.x>CW+PW/2),0);else if(d[1])c=near(cells.filter(q=>q.r===c.r+d[1]),c.x)||c;else{let n=cells.find(q=>q.r===c.r&&q.i===c.i+d[0]);if(loop&&(!n||n.x<CW+PW/2||n.x>W-CW-PW/2)){X+=d[0]*SX;layout();n=cells.find(q=>q.r===c.r&&q.i===c.i+d[0])}c=n||c}
  if(!c)return;sel=c.id;ptr=null;over=null;label(c.it,c.x-60,c.y+c.l+PH);wake();return true}
