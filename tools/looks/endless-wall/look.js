/*COMMON*/
// ---------- The wall: every cover is one flat rectangle drawn by the graphics card; the shader bends them with the speed. ----------
const cv=$('c');let gl=null,P={},W=1,H=1,DPR=1,PW=1,PH=1,GAP=1,SW=1,SH=1,TW=460,TH=215,nIdx=0,DIST=1,X=0,Y=0,vx=0,vy=0,bx=0,by=0,time=0,drag=null,moved=0,ptr=null,over=null,quietPtr=0,finite=null,cells=[];
const tex=new Map(),asked=new Set(),bare=new Set(),jobs=[],hov=new Map(),seen=new Map();let frameNo=0,blank=null;
const VS=`#version 300 es
in vec2 p;uniform vec2 c,z,r,v,m;uniform float t,h,D;out vec2 u;out float s;void main(){u=vec2(p.x+.5,.5-p.y);vec3 w=vec3(c+p*z,0.);vec2 q=w.xy/r;float d=dot(q,q),l=length(v);w.z-=min(d,3.)*(l*260.+46.);w.x+=sin(q.y*3.1+t*2.)*v.y*46.;w.y+=sin(q.x*3.1+t*2.)*v.x*46.;w.xy*=1.-l*.1;float n=length(w.xy-m),k=sin(n*.035-t*7.);w.z+=h*54.+h*k*9.;s=h*k;gl_Position=vec4(w.x/r.x*D,w.y/r.y*D,0.,D-w.z);}`,
FS=`#version 300 es
precision highp float;uniform sampler2D a;uniform vec2 v;uniform float o,g;in vec2 u;in float s;out vec4 f;void main(){vec2 k=v*.02;vec3 c=vec3(texture(a,u+k).r,texture(a,u).g,texture(a,u-k).b)+s*.06;f=vec4(mix(vec3(g),c,o),1.);}`;
function glInit(){
  gl=cv.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'high-performance'});if(!gl)return false;
  const sh=(k,s)=>{const o=gl.createShader(k);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(o));return o};
  const pr=gl.createProgram();gl.attachShader(pr,sh(gl.VERTEX_SHADER,VS));gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,FS));gl.linkProgram(pr);if(!gl.getProgramParameter(pr,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(pr)||'link');gl.useProgram(pr);
  for(const n of ['c','z','r','v','m','t','h','D','o','g','a'])P[n]=gl.getUniformLocation(pr,n);
  const nx=14,ny=8,pt=[],ix=[];for(let y=0;y<=ny;y++)for(let x=0;x<=nx;x++)pt.push(x/nx-.5,y/ny-.5);for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){const i=y*(nx+1)+x;ix.push(i,i+1,i+nx+1,i+1,i+nx+2,i+nx+1)}nIdx=ix.length;
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(pt),gl.STATIC_DRAW);const l=gl.getAttribLocation(pr,'p');gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,2,gl.FLOAT,false,0,0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(ix),gl.STATIC_DRAW);
  blank=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,blank);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([236,236,236,255]));return true}
// Dark is the default for every look; light is the member's own choice, kept by the App.
function paintMode(){document.documentElement.classList.toggle('light',light);if(gl){const b=light?1:22/255;gl.clearColor(b,b,light?1:24/255,1);gl.uniform1f(P.g,light?.925:.17)}}
cv.addEventListener('webglcontextlost',e=>{e.preventDefault();noWall=STAGE.none;show()});
const WIDTH={wide:320,square:220,tall:210};
// Cover size stays the same on every screen: a wider one shows more covers, never bigger ones.
function size(){W=Math.max(1,innerWidth);H=Math.max(1,innerHeight);DPR=Math.min(2,devicePixelRatio||1);const s=(place&&place.shape)||'wide',k=Math.max(.72,Math.min(1.15,H/1000));PW=Math.round(WIDTH[s]*k);PH=Math.round(PW*RATIO[s]);GAP=Math.round(PW*.055)+4;SW=PW+GAP;SH=PH+GAP;DIST=H/2/Math.tan(Math.PI/9);
  const tw=Math.min(640,Math.round(PW*DPR*1.15));if(tw!==TW||Math.round(tw*RATIO[s])!==TH){TW=tw;TH=Math.round(tw*RATIO[s]);dropAll()}
  if(gl){cv.width=Math.round(W*DPR);cv.height=Math.round(H*DPR);gl.viewport(0,0,cv.width,cv.height)}plan();wake()}
function dropAll(){for(const v of tex.values())gl&&gl.deleteTexture(v.t);tex.clear();asked.clear();jobs.length=0}
// Enough titles to fill the window: they repeat in every direction. Fewer: one tidy block, each title once.
function plan(){const need=(Math.ceil(W/SW)+2)*(Math.ceil(H/SH)+2);if(pool.length>=need){finite=null;return}const c=Math.max(1,Math.min(pool.length,Math.floor((W-60)/SW)));const r=Math.ceil(pool.length/c),tall=r*SH;const top=140,room=H-top-96;finite={c,r,max:Math.max(0,tall-room),y0:tall<room?tall/2-SH/2+(96-top)/2:H/2-top-SH/2};}
function place2(){cells=[];const n=pool.length;if(!n)return;
  if(finite){for(let i=0;i<n;i++){const c=i%finite.c,r=i/finite.c|0,y=finite.y0-r*SH+Y;if(y<-H/2-SH||y>H/2+SH)continue;const inRow=r===finite.r-1&&r>0?finite.c:Math.min(n,finite.c);cells.push({id:'f'+i,x:(c-(inRow-1)/2)*SW,y,it:pool[i]})}return}
  const step=Math.max(1,Math.round(n*.381966)),c0=Math.floor((-W/2-X)/SW-.5),c1=Math.ceil((W/2-X)/SW+.5);
  for(let c=c0;c<=c1;c++){const off=mod(c,2)*.5*SH,r0=Math.floor((Y-off-H/2)/SH-.5),r1=Math.ceil((Y-off+H/2)/SH+.5);for(let r=r0;r<=r1;r++)cells.push({id:c+','+r,x:c*SW+X,y:Y-off-r*SH,it:pool[mod(c+r*step,n)]})}}
// Where a cover ends up on screen, to find the one under the pointer.
function pick(px,py){let best=null;for(const c of cells){const q=(c.x/(W/2))**2+(c.y/(H/2))**2,f=DIST/(DIST+Math.min(q,3)*46);if(Math.abs(px-c.x*f)<=PW/2*f&&Math.abs(py-c.y*f)<=PH/2*f)best=c}return best}
function hang(it,bmp){oc.width=TW;oc.height=TH;paint(ox,TW,TH,it,bmp);const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,oc);gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);const old=tex.get(it.k);if(old)gl.deleteTexture(old.t);tex.set(it.k,{t,at:time,used:frameNo})}
function feed(speed){
  const t0=performance.now();for(let i=0;i<3&&jobs.length&&(!i||performance.now()-t0<4);i++){const j=jobs.shift();asked.delete(j.it.k);if(j.bmp||!tex.has(j.it.k))hang(j.it,j.bmp);if(j.bmp)j.bmp.close();else bare.add(j.it.k)}
  if(speed>1500||asked.size>40)return;
  const want=[],mid=c=>c.x*c.x+c.y*c.y;for(const c of cells.slice().sort((a,b)=>mid(a)-mid(b))){const k=c.it.k;if(tex.has(k)||asked.has(k))continue;if(!c.it.c||bare.has(k)){if(jobs.length<60){asked.add(k);jobs.push({it:c.it,bmp:null})}continue}want.push(k);asked.add(k);if(want.length>=24)break}
  if(want.length)send('covers',{ks:want,w:TW});
  const cap=Math.max(160,Math.round(cells.length*1.5));if(tex.size>cap){const old=[...tex].sort((a,b)=>a[1].used-b[1].used);for(const [k,v] of old.slice(0,tex.size-cap)){if(v.used>=frameNo-1)break;gl.deleteTexture(v.t);tex.delete(k)}}}
let raf=0,last=0,secAt=0,secN=0,fps;
const wake=()=>{if(!raf&&gl&&wallOn()&&shown&&!sheet){last=0;raf=requestAnimationFrame(tick)}};
function tick(now){raf=0;if(!wallOn()||!shown||sheet||!gl)return;const dt=last?Math.min(.05,(now-last)/1000):.016;if(!last){secAt=now;secN=0}last=now;time+=dt;frameNo++;secN++;if(now-secAt>=1000){fps=secN*1000/(now-secAt);secAt=now;secN=0}
  const s=still(),drift=!s&&!finite&&!covered&&!drag&&!over&&now-quietPtr>1500&&document.activeElement!==$('q');
  if(!drag){const f=1-Math.pow(.03,dt);vx+=((drift?-24:0)-vx)*f;vy+=((drift?14:0)-vy)*f;if(Math.abs(vx)<1&&!drift)vx=0;if(Math.abs(vy)<1&&!drift)vy=0;X+=vx*dt;Y+=vy*dt}
  if(finite){X=0;const y=Math.max(0,Math.min(finite.max,Y));Y=drag?y+(Y-y)*.4:Y+(y-Y)*Math.min(1,dt*14);if(Math.abs(Y-y)<.3)Y=y}
  const g=a=>s?0:Math.max(-1,Math.min(1,a/3600)),e=Math.min(1,dt*9);bx+=(g(finite?0:vx)-bx)*e;by+=(g(vy)-by)*e;
  place2();feed(Math.hypot(vx,vy));if(ptr&&!drag)point();
  gl.clear(gl.COLOR_BUFFER_BIT);gl.uniform2f(P.r,W/2,H/2);gl.uniform2f(P.z,PW,PH);gl.uniform2f(P.v,bx,by);gl.uniform1f(P.t,time);gl.uniform1f(P.D,DIST);gl.uniform2f(P.m,ptr?ptr.x-W/2:9e4,ptr?H/2-ptr.y:9e4);
  let busy=jobs.length>0,lastH=NaN;const top=[];
  const draw=(c,h)=>{const x=tex.get(c.it.k);let o=0;if(x){x.used=frameNo;o=s?1:Math.min(1,(time-x.at)/.45);if(o<1)busy=true}gl.bindTexture(gl.TEXTURE_2D,x?x.t:blank);if(h!==lastH){gl.uniform1f(P.h,h);lastH=h}gl.uniform1f(P.o,o);gl.uniform2f(P.c,c.x,c.y);gl.drawElements(gl.TRIANGLES,nIdx,gl.UNSIGNED_SHORT,0)};
  for(const c of cells){let h=hov.get(c.id)||0;const to=over&&over.id===c.id&&!drag&&!s?1:0;if(h||to){h+=(to-h)*Math.min(1,dt*8);if(!to&&h<.01){hov.delete(c.id);h=0}else{hov.set(c.id,h);busy=true}}if(h)top.push([c,h]);else draw(c,0)}
  for(const [c,h] of top)draw(c,h);
  if(drift||drag||busy||vx||vy||Math.hypot(bx,by)>.002||(finite&&(Y<0||Y>finite.max)))raf=requestAnimationFrame(tick);else{fps=undefined;last=0}}
setInterval(()=>{send('beat',fps===undefined||!raf?{}:{fps:Math.round(fps)});fps=undefined},1000);
function point(){const o=pick(ptr.x-W/2,H/2-ptr.y);if((o&&o.id)!==(over&&over.id)){over=o;cv.classList.toggle('on',!!o);label(o&&o.it,ptr.x,ptr.y)}}
cv.onpointerdown=e=>{if(e.button)return;drag=[e.clientX,e.clientY,performance.now()];moved=0;cv.classList.add('d');cv.setPointerCapture(e.pointerId);label(null);wake()};
cv.onpointermove=e=>{const now=performance.now();quietPtr=now;ptr={x:e.clientX,y:e.clientY};if(drag){const dx=e.clientX-drag[0],dy=e.clientY-drag[1],d=Math.max(.008,(now-drag[2])/1000);moved+=Math.abs(dx)+Math.abs(dy);vx+=(dx/d-vx)*.4;vy+=(-dy/d-vy)*.4;X+=dx;Y-=dy;drag=[e.clientX,e.clientY,now]}else{point();label(over&&over.it,ptr.x,ptr.y)}wake()};
const drop=e=>{if(!drag)return;if(performance.now()-drag[2]>90)vx=vy=0;drag=null;cv.classList.remove('d');if(e&&moved<7){const c=pick(e.clientX-W/2,H/2-e.clientY);if(c)openTitle(c.it,e.clientX,e.clientY)}wake()};
cv.onpointerup=drop;cv.onpointercancel=()=>drop();cv.onpointerleave=()=>{ptr=over=null;cv.classList.remove('on');label(null);wake()};
cv.addEventListener('wheel',e=>{e.preventDefault();const k=e.deltaMode===1?33:1;if(e.shiftKey&&!e.deltaX)vx-=e.deltaY*k*4.2;else{vx-=e.deltaX*k*4.2;vy+=e.deltaY*k*4.2}quietPtr=performance.now();wake()},{passive:false});

// ---------- What the shared part asks of a stage ----------
INK.splice(0,INK.length,['#f3f3f4','#111'],['#2b2b30','#fff'],['#7f9bff','#0b1030'],['#d2d2d6','#111'],['#1f3cff','#fff'],['#4b4b52','#fff']);
const STAGE={name:'Wall',slow:'The wall ran slowly on this PC, so here is the list.',none:'This PC cannot draw the wall.'};
function stageStart(){try{return glInit()}catch(e){gl=null;throw e}}
const stageKeep=()=>({}),stageRestore=()=>{},stageBars=()=>{};
const stageWants=(k,bmp)=>asked.has(k)&&bmp.width===TW;
function stagePic(k,bmp){if(!asked.has(k))return false;const it=pool.find(r=>r.k===k);if(it&&jobs.length<200)jobs.push({it,bmp});else{asked.delete(k);if(bmp)bmp.close()}wake();return true}
const stageSpot=()=>[X/SW,Y/SH],stageDrop=()=>dropAll();
function stageGo(s){X=s[0]*SW;Y=s[1]*SH;vx=vy=0}
function stageLeave(){label(null);over=null}
function stagePool(reset){if(reset){X=Y=0;vx=!still()&&!finite?-1500:0;vy=!still()&&!finite?500:0;hov.clear();over=null}plan();if(finite)vx=vy=0}
function stageShow(on){cv.hidden=!on}
function stageKey(k){const a={ArrowLeft:[1,0],ArrowRight:[-1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[k];if(a){quietPtr=performance.now();vx+=a[0]*900;vy+=a[1]*900;wake();return true}if(k==='Enter'){const c=pick(0,0)||cells[0];if(c)openTitle(c.it);return true}}
