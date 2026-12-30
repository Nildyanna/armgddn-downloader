/*COMMON*/
Object.assign(TX.de,{Bricks:'Steine','Knocked loose':'Losgeschlagen','Best {n}':'Rekord {n}','Move below the bricks to play. Click there to lock the mouse to the paddle; click again or press Esc to let go. What you break lands here.':'Bewege die Maus unter die Steine, um zu spielen. Klicke dort, um die Maus an den Schläger zu binden; ein weiterer Klick oder Esc lässt sie los. Was du zerschlägst, landet hier.','Turn animations on to play.':'Zum Spielen Animationen einschalten.','Previous wall':'Vorige Wand','Next wall':'Nächste Wand','The game ran slowly on this PC, so here is the list.':'Das Spiel lief auf diesem PC langsam, daher die Liste.','This PC cannot draw the bricks.':'Dieser PC kann die Steine nicht darstellen.'});
Object.assign(TX.es,{Bricks:'Ladrillos','Knocked loose':'Derribados','Best {n}':'Récord {n}','Move below the bricks to play. Click there to lock the mouse to the paddle; click again or press Esc to let go. What you break lands here.':'Mueve el ratón debajo de los ladrillos para jugar. Haz clic ahí para fijar el ratón a la pala; otro clic o Esc lo suelta. Lo que rompas acaba aquí.','Turn animations on to play.':'Activa las animaciones para jugar.','Previous wall':'Muro anterior','Next wall':'Muro siguiente','The game ran slowly on this PC, so here is the list.':'El juego iba lento en este PC, así que aquí está la lista.','This PC cannot draw the bricks.':'Este PC no puede mostrar los ladrillos.'});
Object.assign(TX.fr,{Bricks:'Briques','Knocked loose':'Décrochés','Best {n}':'Record {n}','Move below the bricks to play. Click there to lock the mouse to the paddle; click again or press Esc to let go. What you break lands here.':'Placez la souris sous les briques pour jouer. Cliquez-y pour attacher la souris à la raquette ; un autre clic ou Échap la libère. Ce que vous cassez arrive ici.','Turn animations on to play.':'Activez les animations pour jouer.','Previous wall':'Mur précédent','Next wall':'Mur suivant','The game ran slowly on this PC, so here is the list.':'Le jeu était lent sur ce PC, voici donc la liste.','This PC cannot draw the bricks.':'Ce PC ne peut pas afficher les briques.'});
Object.assign(TX['pt-BR'],{Bricks:'Tijolos','Knocked loose':'Derrubados','Best {n}':'Recorde {n}','Move below the bricks to play. Click there to lock the mouse to the paddle; click again or press Esc to let go. What you break lands here.':'Mova o mouse para baixo dos tijolos para jogar. Clique ali para prender o mouse à raquete; outro clique ou Esc solta. O que você quebrar cai aqui.','Turn animations on to play.':'Ative as animações para jogar.','Previous wall':'Parede anterior','Next wall':'Próxima parede','The game ran slowly on this PC, so here is the list.':'O jogo ficou lento neste PC, então aqui está a lista.','This PC cannot draw the bricks.':'Este PC não consegue mostrar os tijolos.'});
Object.assign(TX.ru,{Bricks:'Кирпичи','Knocked loose':'Выбито','Best {n}':'Рекорд {n}','Move below the bricks to play. Click there to lock the mouse to the paddle; click again or press Esc to let go. What you break lands here.':'Уведите мышь под кирпичи, чтобы играть. Щёлкните там, чтобы закрепить мышь за ракеткой; ещё один щелчок или Esc отпустит её. Всё, что разобьёте, попадёт сюда.','Turn animations on to play.':'Включите анимацию, чтобы играть.','Previous wall':'Предыдущая стена','Next wall':'Следующая стена','The game ran slowly on this PC, so here is the list.':'Игра работала медленно на этом ПК, поэтому показан список.','This PC cannot draw the bricks.':'Этот ПК не может показать кирпичи.'});
const STAGE={name:'Bricks',slow:'The game ran slowly on this PC, so here is the list.',none:'This PC cannot draw the bricks.'};
face='900 extra-condensed';faceSize=.25;INK.splice(0,INK.length,['#ffd400','#1b0b04'],['#ff5a1f','#1b0b04'],['#fff3e0','#1b0b04'],['#c42a0a','#fff'],['#11705a','#fff'],['#2547b8','#fff'],['#8fe3ff','#1b0b04']);

// ---------- The court. Two canvases: the bricks (drawn again only when one moves) and the ball on top (only the spots that changed). ----------
const cv=$('c'),fx=$('b');let x=null,f=null,W=1,H=1,DPR=1,CW=1,T0=140,COL=null,time=0;
let PW=1,PH=1,cols=1,rowsN=1,per=1,page=0,bricks=[],wallKey='',gone=new Set(),over=null,ptr=null,playAt=-1e9,pick1=null,dirty=true;
let balls=[],bits=[],marks=[],pad={x:0,w:200,s:0},push=0,score=0,best=0,combo=0,won=[],shake=0;
const WIDTH={wide:270,square:190,tall:172},GAP=12,EDGE=26,SOLID=2;
const sprites=new Map(),asked=new Set(),bare=new Set();let TW=300;
const pages=()=>Math.max(1,Math.ceil(pool.length/per));
// The paddle is yours from the moment the mouse goes below the bricks. Held still there it stays yours for a while; gone up to the bricks or off the look, for 4 seconds.
// "game" is the click that locks the mouse to the paddle until the next click or Esc.
let low=false,game=false,heldAt=0,freeAt=-1e9,lockAt=0;
const playing=()=>game||performance.now()-playAt<(low?20000:4000);
const floorY=()=>H-54,wallEnd=()=>T0+rowsN*(PH+GAP);
function paintMode(){document.documentElement.classList.toggle('light',light);COL=light?{bg:'#ff5a1f',line:'#ffffffb0',shade:'#0000003a',blank:'#ffb08e',ball:'#fff',rim:'#1b0b04',pad:'#1b0b04',top:'#ffd400'}:{bg:'#1a110c',line:'#4d3a2e',shade:'#00000070',blank:'#38261b',ball:'#fff',rim:'#1b0b04',pad:'#ff5a1f',top:'#ffd400'};dirty=true}
function size(){W=Math.max(1,innerWidth);H=Math.max(1,innerHeight);DPR=Math.min(2,devicePixelRatio||1,Math.max(1,5120/W));const side=W>=1200;CW=side?W-300:W;T0=place&&place.view==='library'&&place.crumbs.length?196:152;
  for(const c of [cv,fx]){c.width=Math.round(W*DPR);c.height=Math.round(H*DPR)}marks=[];
  // Bricks keep their size on every screen: a wider one gets more of them.
  const s=(place&&place.shape)||'wide',k=Math.max(.74,Math.min(1.15,H/1000)),r=RATIO[s],want=WIDTH[s]*k,room=CW-2*EDGE;cols=Math.max(1,Math.floor((room+GAP)/(want+GAP)));PW=(room-(cols-1)*GAP)/cols;PH=PW*r;rowsN=Math.max(1,Math.floor((H-T0)*(s==='tall'||H>1100?.68:.58)/(PH+GAP)));per=cols*rowsN;
  const tw=Math.min(640,Math.round(PW*DPR));if(tw!==TW){TW=tw;sprites.clear();asked.clear()}
  pad.w=Math.max(170,Math.min(380,CW*.1));pad.x=Math.max(pad.w/2,Math.min(CW-pad.w/2,pad.x||CW/2));build(true);serve();stageSide();wake()}
function build(force){page=Math.min(page,pages()-1);const its=pool.slice(page*per,page*per+per),key=page+'|'+cols+'|'+PW+'|'+T0+'|'+its.map(i=>i.k).join();if(key===wallKey&&!force){for(const b of bricks){const n=its.find(i=>i.k===b.it.k);if(n)b.it=n}return}
  const same=key===wallKey;if(!same){gone=new Set();bits=[]}wallKey=key;over=null;bricks=[];its.forEach((it,i)=>{if(gone.has(it.k))return;const c=i%cols,r=i/cols|0;bricks.push({it,x:EDGE+c*(PW+GAP),y:T0+r*(PH+GAP),hp:SOLID,b:0,lift:0,drop:same||still()?0:-(H*.55)-(rowsN-r)*70-c*(500/cols)})});dirty=true;stagePager()}
function turn(d){const n=pages();if(n<2)return;page=mod(page+d,n);build();serve();wake()}
// A served ball: one for every 1500 or so pixels of court, so a very wide court is not left empty.
function serve(one){const n=Math.max(1,Math.min(3,Math.round(CW/1500))),mk=i=>({x:n>1&&!one?CW*(i+.5)/n:pad.x,y:floorY()-30,vx:(Math.random()<.5?-1:1)*H*(.25+Math.random()*.25),vy:-H*.72,r:Math.max(10,Math.min(15,H*.012)),tr:[]});if(one)balls.push(mk(0));else balls=Array.from({length:n},(_,i)=>mk(i));for(const b of balls)b.y=Math.max(wallEnd()+30,b.y)}

// ---------- Pictures ----------
const dot=document.createElement('canvas');dot.width=8;dot.height=4;const dx=dot.getContext('2d',{willReadFrequently:true});
// The side's colour comes from the picture itself, never from a drawn canvas: reading one back makes the page wait for the graphics card.
function sideOf(it,bmp){let m;if(bmp){dx.imageSmoothingQuality='high';dx.drawImage(bmp,0,0,8,4);const d=dx.getImageData(0,0,8,4).data;m=[0,0,0];for(let i=0;i<d.length;i++)if(i%4<3)m[i%4]+=d[i]/32}else{const h=parseInt(INK[hash(it.t)%INK.length][0].slice(1),16);m=[h>>16,h>>8&255,h&255]}return `rgb(${m.map(v=>v*.45|0)})`}
function sprite(it,bmp){const side=sideOf(it,bmp),c=document.createElement('canvas');c.width=TW;c.height=Math.round(TW*PH/PW);paint(c.getContext('2d'),c.width,c.height,it,bmp);sprites.set(it.k,{c,side,at:time});dirty=true}
function feed(){if(asked.size>30)return;const need=[],look=(l,max)=>{let made=0;for(const it of l){if(sprites.has(it.k)||asked.has(it.k))continue;if(!it.c||bare.has(it.k)){if(made++<8)sprite(it,null);continue}if(need.length<max){need.push(it.k);asked.add(it.k)}}};look(bricks.map(b=>b.it),30);if(!need.length&&pages()>1){const p=(page+1)%pages();look(pool.slice(p*per,p*per+per),16)}
  if(need.length)send('covers',{ks:need,w:TW});
  if(sprites.size>per*4+60){const live=new Set(pool.slice(page*per,(page+2)*per).map(i=>i.k));for(const k of sprites.keys()){if(sprites.size<=per*3)break;if(!live.has(k))sprites.delete(k)}}}
const stageWants=(k,bmp)=>asked.has(k)&&bmp.width===TW;
function stagePic(k,bmp){if(!asked.has(k))return false;asked.delete(k);const it=pool.find(r=>r.k===k);if(it){if(!bmp)bare.add(k);sprite(it,bmp)}if(bmp)bmp.close();wake();return true}

// ---------- Play ----------
const rnd=(a,b)=>a+Math.random()*(b-a);
function smash(b,o){bricks.splice(bricks.indexOf(b),1);gone.add(b.it.k);if(over===b){over=null;label(null)}const s=sprites.get(b.it.k),n=5,m=3;if(s)for(let i=0;i<n;i++)for(let j=0;j<m;j++)bits.push({s,sx:i/n,sy:j/m,n,m,w:PW/n,h:PH/m,x:b.x+(i+.5)*PW/n,y:b.y+(j+.5)*PH/m,vx:(i/(n-1)-.5)*520+o.vx*.25+rnd(-60,60),vy:rnd(-420,-60)+o.vy*.2,a:0,va:rnd(-7,7),l:1.6});
  combo++;const p=100*combo;score+=p;best=Math.max(best,score);bits.push({t:'+'+p,x:b.x+PW/2,y:b.y+PH/2,vx:0,vy:-120,l:1.1});won=[b.it,...won.filter(w=>w.k!==b.it.k)].slice(0,8);shake=12;dirty=true;stageShelf();if(!bricks.length){keep();setTimeout(()=>turn(1)||(pages()<2&&(gone.clear(),wallKey='',build(),serve(),wake())),500)}}
function step(dt){if(game&&performance.now()-heldAt>60000)setGame(false);const me=playing(),fl=floorY();
  for(const b of bricks){if(b.drop){b.drop=b.drop>-1?0:b.drop*Math.pow(.004,dt);dirty=true}if(b.b){b.b*=Math.pow(.003,dt);if(b.b<.02)b.b=0;dirty=true}const to=b===over?1:0;if(b.lift!==to){b.lift+=(to-b.lift)*Math.min(1,dt*16);if(Math.abs(b.lift-to)<.02)b.lift=to;dirty=true}}
  let aim=null,soon=9;for(const o of balls)if(o.vy>0){const t=(fl-o.y)/o.vy;if(t<soon){soon=t;aim=o}}
  if(push){playAt=performance.now();pad.x+=push*dt*Math.max(1100,CW*.8)}else if(!me&&aim){const land=mirror(aim.x+aim.vx*soon);pad.x+=(land+Math.sin(time*1.7)*pad.w*.3-pad.x)*Math.min(1,dt*7)}
  pad.x=Math.max(pad.w/2,Math.min(CW-pad.w/2,pad.x));pad.s*=Math.pow(.01,dt);
  const lost=[];for(const o of balls){o.tr.push(o.x,o.y);if(o.tr.length>28)o.tr.splice(0,2);const n=Math.max(1,Math.ceil(Math.hypot(o.vx,o.vy)*dt/(o.r*.8)));
    for(let i=0;i<n;i++){o.x+=o.vx*dt/n;o.y+=o.vy*dt/n;if(o.x<o.r){o.x=o.r;o.vx=Math.abs(o.vx)}if(o.x>CW-o.r){o.x=CW-o.r;o.vx=-Math.abs(o.vx)}if(o.y<T0-12+o.r){o.y=T0-12+o.r;o.vy=Math.abs(o.vy)}
      if(o.vy>0&&o.y+o.r>fl&&o.y<fl+24&&Math.abs(o.x-pad.x)<pad.w/2+o.r){const a=(o.x-pad.x)/(pad.w/2+o.r)*1.05,sp=Math.min(H*1.25,Math.max(H*.75,Math.hypot(o.vx,o.vy)*(me?1.02:1)));o.vx=Math.sin(a)*sp;o.vy=-Math.cos(a)*sp;pad.s=1;combo=0}
      else if(!me&&o.y>H-o.r){o.y=H-o.r;o.vy=-Math.abs(o.vy)}
      if(o.y<wallEnd()+o.r)for(const b of bricks){if(b.drop<-6)continue;const nx=Math.max(b.x,Math.min(o.x,b.x+PW)),ny=Math.max(b.y,Math.min(o.y,b.y+PH)),ex=o.x-nx,ey=o.y-ny;if(ex*ex+ey*ey<o.r*o.r){if(Math.abs(ex)>Math.abs(ey)){o.vx=Math.sign(ex||1)*Math.abs(o.vx);o.x=nx+Math.sign(ex||1)*(o.r+.5)}else{o.vy=Math.sign(ey||1)*Math.abs(o.vy);o.y=ny+Math.sign(ey||1)*(o.r+.5)}b.b=1;dirty=true;if(me){if(--b.hp<=0)smash(b,o);else{score+=10;best=Math.max(best,score);shake=Math.max(shake,3);stageShelf()}}break}}
      if(Math.abs(o.vy)<H*.12)o.vy=(o.vy<0?-1:1)*H*.12}
    if(o.y>H+40)lost.push(o)}
  for(const o of lost){balls.splice(balls.indexOf(o),1);combo=0;serve(1)}
  for(const p of bits){p.l-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;if(!p.t){p.vy+=1700*dt;p.a+=p.va*dt}}bits=bits.filter(p=>p.l>0&&p.y<H+90);shake*=Math.pow(.002,dt);if(shake<.3)shake=0}
const mirror=v=>{const m=mod(v,2*CW);return m>CW?2*CW-m:m};

// ---------- Drawing ----------
function drawWall(){dirty=false;x.setTransform(DPR,0,0,DPR,0,0);x.fillStyle=COL.bg;x.fillRect(0,0,W,H);
  x.strokeStyle=COL.line;x.lineWidth=5;const ly=wallEnd()+(H-wallEnd())*.36,r=Math.min(150,(H-wallEnd())*.27);x.beginPath();x.moveTo(0,ly);x.lineTo(CW,ly);x.moveTo(CW/2,ly);x.lineTo(CW/2,H);x.moveTo(CW/2+r,ly);x.arc(CW/2,ly,r,0,7);x.stroke();
  const vx=CW/2,vy=H*1.1,dp=.04;let wait=false;x.save();x.beginPath();x.rect(0,T0-20,W,H);x.clip();   // bricks come in from behind the row of sections
 const top=b=>b.y+b.drop-Math.sin(b.b*7)*b.b*11-b.lift*7;
  // Every side first, then every face, so a brick's side never lies over the brick next to it.
  for(const b of bricks){const s=sprites.get(b.it.k),X=b.x,Y=top(b);if(Y+PH<60)continue;const X2=X+PW,Y2=Y+PH,q=px=>px+Math.max(-26,Math.min(26,(vx-px)*dp)),t=py=>py+(vy-py)*dp,a=q(X),c=q(X2),d=t(Y2),e=t(Y);
    x.fillStyle=COL.shade;x.beginPath();x.moveTo(X,Y2);x.lineTo(X2,Y2);x.lineTo(c+4,d+13);x.lineTo(a-4,d+13);x.fill();
    x.fillStyle=s?s.side:'#0006';x.beginPath();x.moveTo(X,Y2);x.lineTo(a,d);x.lineTo(c,d);x.lineTo(X2,Y2);x.fill();x.beginPath();if(c<X2-.5){x.moveTo(X,Y);x.lineTo(a,e);x.lineTo(a,d);x.lineTo(X,Y2)}if(a>X+.5){x.moveTo(X2,Y);x.lineTo(c,e);x.lineTo(c,d);x.lineTo(X2,Y2)}x.fill()}
  for(const b of bricks){const s=sprites.get(b.it.k),X=b.x,Y=top(b);if(Y+PH<60)continue;
    if(s){const o=still()?1:Math.min(1,(time-s.at)/.3);if(o<1){x.fillStyle=COL.blank;x.fillRect(X,Y,PW,PH);x.globalAlpha=o;wait=true}x.drawImage(s.c,X,Y,PW,PH);x.globalAlpha=1}else{x.fillStyle=COL.blank;x.fillRect(X,Y,PW,PH)}
    if(b.hp<SOLID){const g=(u,v)=>[X+PW*u,Y+PH*v];for(const [w,col] of [[7,'#1b0b04'],[2.5,'#fff']]){x.strokeStyle=col;x.lineWidth=w;x.beginPath();x.moveTo(...g(.62,0));x.lineTo(...g(.7,.34));x.lineTo(...g(.59,.56));x.lineTo(...g(.7,1));x.moveTo(...g(.7,.34));x.lineTo(...g(1,.2));x.moveTo(...g(.59,.56));x.lineTo(...g(.3,.72));x.stroke()}}
    if(b===over||b===pick1){x.strokeStyle='#ffd400';x.lineWidth=5;x.strokeRect(X+2.5,Y+2.5,PW-5,PH-5)}}
  x.restore();if(wait)dirty=true}
function drawPlay(){f.setTransform(DPR,0,0,DPR,0,0);for(const m of marks)f.clearRect(...m);marks=[];if(still())return;const mark=(a,b,c,d)=>marks.push([Math.floor(a)-2,Math.floor(b)-2,Math.ceil(c)+4,Math.ceil(d)+4]);
  for(const o of balls){const n=o.tr.length/2;for(let i=0;i<n;i++){const r=o.r*(i+1)/n*.9,X=o.tr[i*2],Y=o.tr[i*2+1];f.globalAlpha=(i+1)/n*.6;f.fillStyle='#ffd400';f.beginPath();f.arc(X,Y,r,0,7);f.fill();mark(X-r,Y-r,r*2,r*2)}f.globalAlpha=1}
  for(const p of bits){f.save();f.translate(p.x,p.y);if(p.t){f.globalAlpha=Math.min(1,p.l*2);f.font='900 extra-condensed 60px Archivo,sans-serif';f.textAlign='center';f.textBaseline='middle';f.lineWidth=10;f.lineJoin='round';f.strokeStyle='#1b0b04';f.strokeText(p.t,0,0);f.fillStyle='#ffd400';f.fillText(p.t,0,0);const w=f.measureText(p.t).width;mark(p.x-w/2-8,p.y-42,w+16,84)}else{f.rotate(p.a);const c=p.s.c;f.drawImage(c,p.sx*c.width,p.sy*c.height,c.width/p.n,c.height/p.m,-p.w/2,-p.h/2,p.w,p.h);const r=Math.hypot(p.w,p.h)/2;mark(p.x-r,p.y-r,r*2,r*2)}f.restore()}
  const s=pad.s*9,y=floorY();f.fillStyle=COL.shade;f.fillRect(pad.x-pad.w/2+5,y+18,pad.w,16);f.fillStyle=COL.pad;f.fillRect(pad.x-pad.w/2-s,y+s*.6,pad.w+s*2,22);f.fillStyle=COL.top;f.fillRect(pad.x-pad.w/2-s,y+s*.6,pad.w+s*2,7);mark(pad.x-pad.w/2-12,y-2,pad.w+28,40);
  for(const o of balls){const st=1+Math.hypot(o.vx,o.vy)/H*.16,R=o.r*st+3;f.save();f.translate(o.x,o.y);f.rotate(Math.atan2(o.vy,o.vx));f.scale(st,1/st);f.fillStyle=COL.ball;f.strokeStyle=COL.rim;f.lineWidth=3;f.beginPath();f.arc(0,0,o.r,0,7);f.fill();f.stroke();f.restore();mark(o.x-R,o.y-R,R*2,R*2)}}
let raf=0,last=0,secAt=0,secN=0,fps;
const canRun=()=>x&&wallOn()&&shown&&!sheet&&!covered;
const wake=()=>{if(!raf&&canRun()){last=0;raf=requestAnimationFrame(tick)}};
function tick(now){raf=0;if(!canRun()){setGame(false);return}const dt=last?Math.min(.034,(now-last)/1000):.016;if(!last){secAt=now;secN=0}last=now;time+=dt;secN++;if(now-secAt>=1000){fps=secN*1000/(now-secAt);secAt=now;secN=0}
  const s=still();if(s){for(const b of bricks){b.drop=b.b=0;b.lift=b===over?1:0}bits=[];shake=0}else step(dt);feed();if(dirty)drawWall();drawPlay();
  const m=shake?`translate(${rnd(-shake,shake).toFixed(1)}px,${rnd(-shake,shake).toFixed(1)}px)`:'';if(cv.style.transform!==m)cv.style.transform=fx.style.transform=m;cv.classList.toggle('play',!s&&!over&&playing());
  if(!s||dirty||asked.size===0&&bricks.some(b=>!sprites.has(b.it.k)))raf=requestAnimationFrame(tick);else{fps=undefined;last=0}}
setInterval(()=>{send('beat',fps===undefined||!raf?{}:{fps:Math.round(fps)});fps=undefined},1000);

// ---------- Mouse, side panel, and what the shared part asks of a stage ----------
const hit=(px,py)=>bricks.find(b=>px>=b.x&&px<=b.x+PW&&py>=b.y&&py<=b.y+PH)||null;
const below=e=>e.target===cv&&e.clientX<CW&&e.clientY>wallEnd()+8&&!hit(e.clientX,e.clientY);
const padTo=v=>{pad.x=Math.max(pad.w/2,Math.min(CW-pad.w/2,v));wake()};
// Heard on the whole page, so a brick, a button or the side panel under the pointer does not take the paddle away.
addEventListener('pointermove',e=>{const t=performance.now();if(game){heldAt=t;
    // Under a true lock only movements count. The first moments, and a single jump of 500 pixels, are the system putting the pointer back, not the hand.
    if(!document.pointerLockElement)padTo(e.clientX);else if(t-lockAt>80&&Math.abs(e.movementX)<500)padTo(pad.x+e.movementX);return}
  if(!canRun()||still())return;const was=playing();low=below(e);if(low)playAt=t;else if(was&&playAt<t-4000)playAt=t;if(low||was&&!push)padTo(e.clientX)},true);
document.documentElement.addEventListener('pointerleave',e=>{if(!document.pointerLockElement&&(game||playing()))padTo(e.clientX)});
function setGame(on){if(game===on)return;game=on;const t=performance.now();heldAt=playAt=t;if(!on)freeAt=t;document.documentElement.classList.toggle('game',on);
  if(on){over=null;label(null);cv.classList.remove('on');dirty=true;
    // A true lock keeps the pointer inside, whatever is next to the look. Before version 4 the App does not allow it, and the paddle follows the pointer.
    if(ver>=4)try{const p=cv.requestPointerLock();if(p&&p.catch)p.catch(()=>{})}catch(e){}}
  else if(document.pointerLockElement)document.exitPointerLock();wake()}
document.addEventListener('pointerlockchange',()=>{lockAt=performance.now();if(!document.pointerLockElement)setGame(false);else if(!game)document.exitPointerLock()});
for(const n of ['pointerdown','mousedown','click'])addEventListener(n,e=>{if(!game)return;e.preventDefault();e.stopImmediatePropagation();if(n==='click')setGame(false)},true);
addEventListener('keydown',e=>{if(e.key==='Escape'&&(game||performance.now()-freeAt<300)){e.preventDefault();e.stopImmediatePropagation();setGame(false)}},true);
cv.onpointermove=e=>{if(game)return;ptr={x:e.clientX,y:e.clientY};pick1=null;const o=hit(ptr.x,ptr.y);if(o!==over){over=o;dirty=true;cv.classList.toggle('on',!!o)}label(o&&o.it,ptr.x,ptr.y);wake()};
cv.onpointerleave=()=>{ptr=over=null;dirty=true;cv.classList.remove('on');label(null);wake()};
cv.onclick=e=>{const b=hit(e.clientX,e.clientY);if(b)openTitle(b.it,e.clientX,e.clientY);else if(below(e)&&canRun()&&!still())setGame(true)};
let wheelAt=0;cv.addEventListener('wheel',e=>{e.preventDefault();const n=performance.now();if(game||n-wheelAt<320||Math.abs(e.deltaY)+Math.abs(e.deltaX)<8)return;wheelAt=n;turn((e.deltaY||e.deltaX)>0?1:-1)},{passive:false});
$('pp').onclick=()=>turn(-1);$('px').onclick=()=>turn(1);
$('w').onclick=e=>{const b=e.target.closest('button');if(b){const it=won.find(w=>w.k===b.dataset.k);if(it)openTitle(it)}};
addEventListener('keyup',e=>{if(/^[ad]$/i.test(e.key))push=0});addEventListener('blur',()=>{push=0;setGame(false)});
function stageStart(){x=cv.getContext('2d',{alpha:false});f=fx.getContext('2d');return !!(x&&f)}
const stageKeep=()=>({best}),stageRestore=k=>{if(Number.isFinite(k.best))best=Math.max(0,Math.round(k.best))};
function stageShelf(){$('sc').textContent=score.toLocaleString('en-US');$('be').textContent=best?T('Best {n}',{n:best.toLocaleString('en-US')}):'';$('w').innerHTML=won.map(i=>`<button data-k="${i.k}"><b>${esc(i.t)}</b><span>${esc(i.s)}</span></button>`).join('')}
function stagePager(){$('pn').textContent=(page+1)+' / '+pages();$('pp').setAttribute('aria-label',T('Previous wall'));$('px').setAttribute('aria-label',T('Next wall'));$('pp').disabled=$('px').disabled=pages()<2}
function stageSide(){const on=wallOn()&&W>=1200;$('side').hidden=!on;document.documentElement.classList.toggle('side',!!on)}
function stageBars(){$('pg').hidden=!wallOn();$('kl').textContent=T('Knocked loose');$('hint').textContent=T(still()?'Turn animations on to play.':'Move below the bricks to play. Click there to lock the mouse to the paddle; click again or press Esc to let go. What you break lands here.');document.documentElement.classList.toggle('has-crumbs',!$('crumbs').hidden);stagePager();stageSide();stageShelf()}
const stageSpot=()=>page,stageDrop=()=>{sprites.clear();asked.clear();dirty=true};
function stageGo(s){page=s;wallKey='';build();serve()}
function stageLeave(){setGame(false);label(null);over=null;push=0;dirty=true;keep()}
function stagePool(reset){if(reset){setGame(false);page=0;wallKey='';const t=place&&place.view==='library'&&place.crumbs.length?196:152;if(t!==T0)return size()}build();if(reset)serve()}
function stageShow(on){if(!on)setGame(false);cv.hidden=fx.hidden=!on;dirty=true}
function stageKey(k){const l=k.toLowerCase();if(l==='a'||l==='d'){push=l==='a'?-1:1;wake();return true}if(k==='PageDown'||k==='PageUp'){turn(k==='PageDown'?1:-1);return true}
  const d={ArrowLeft:-1,ArrowRight:1,ArrowUp:-cols,ArrowDown:cols}[k];if(d&&bricks.length){const i=bricks.indexOf(pick1);pick1=bricks[i<0?0:Math.max(0,Math.min(bricks.length-1,i+d))];label(pick1.it,pick1.x,pick1.y+PH);dirty=true;wake();return true}if(k==='Enter'&&pick1){openTitle(pick1.it,pick1.x+PW/2,pick1.y+PH/2);return true}}
