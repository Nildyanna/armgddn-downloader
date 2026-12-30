/*COMMON*/
Object.assign(TX.de,{Planet:'Planet','The planet ran slowly on this PC, so here is the list.':'Der Planet lief auf diesem PC langsam, daher die Liste.','This PC cannot draw the planet.':'Dieser PC kann den Planeten nicht darstellen.'});
Object.assign(TX.es,{Planet:'Planeta','The planet ran slowly on this PC, so here is the list.':'El planeta iba lento en este PC, así que aquí está la lista.','This PC cannot draw the planet.':'Este PC no puede mostrar el planeta.'});
Object.assign(TX.fr,{Planet:'Planète','The planet ran slowly on this PC, so here is the list.':'La planète était lente sur ce PC, voici donc la liste.','This PC cannot draw the planet.':'Ce PC ne peut pas afficher la planète.'});
Object.assign(TX['pt-BR'],{Planet:'Planeta','The planet ran slowly on this PC, so here is the list.':'O planeta ficou lento neste PC, então aqui está a lista.','This PC cannot draw the planet.':'Este PC não consegue mostrar o planeta.'});
Object.assign(TX.ru,{Planet:'Планета','The planet ran slowly on this PC, so here is the list.':'Планета работала медленно на этом ПК, поэтому показан список.','This PC cannot draw the planet.':'Этот ПК не может показать планету.'});
const STAGE={name:'Planet',slow:'The planet ran slowly on this PC, so here is the list.',none:'This PC cannot draw the planet.'};
face='700';faceSize=.2;fam='Fredoka';INK.splice(0,INK.length,['#ff6b57','#23203f'],['#c5e04f','#23203f'],['#22b8cf','#0b2530'],['#4cc56a','#0c2a1c'],['#ff9ac1','#4a1230'],['#f6ecd2','#23203f'],['#2f6fd0','#fff'],['#ffa726','#33200a']);

// ---------- Small 3D kit: shapes are lists of flat triangles; a part is one buffer with its own place and turn. ----------
const mul=(a,b)=>{const o=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)o[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];return o};
const Mt=(x,y,z)=>new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,x,y,z,1]),Ms=(x,y=x,z=x)=>new Float32Array([x,0,0,0,0,y,0,0,0,0,z,0,0,0,0,1]);
const Mx=a=>{const c=Math.cos(a),s=Math.sin(a);return new Float32Array([1,0,0,0,0,c,s,0,0,-s,c,0,0,0,0,1])},My=a=>{const c=Math.cos(a),s=Math.sin(a);return new Float32Array([c,0,-s,0,0,1,0,0,s,0,c,0,0,0,0,1])},Mz=a=>{const c=Math.cos(a),s=Math.sin(a);return new Float32Array([c,s,0,0,-s,c,0,0,0,0,1,0,0,0,0,1])};
const at3=(m,p)=>[m[0]*p[0]+m[4]*p[1]+m[8]*p[2]+m[12],m[1]*p[0]+m[5]*p[1]+m[9]*p[2]+m[13],m[2]*p[0]+m[6]*p[1]+m[10]*p[2]+m[14]];
const norm=v=>{const l=Math.hypot(...v)||1;return v.map(a=>a/l)},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],away=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
const quad=(a,b,c,d)=>[a,b,c,a,c,d];
function box(x,y,z){x/=2;y/=2;z/=2;const p=(i,j,k)=>[i*x,j*y,k*z];return [...quad(p(-1,-1,1),p(1,-1,1),p(1,1,1),p(-1,1,1)),...quad(p(1,-1,-1),p(-1,-1,-1),p(-1,1,-1),p(1,1,-1)),...quad(p(1,-1,1),p(1,-1,-1),p(1,1,-1),p(1,1,1)),...quad(p(-1,-1,-1),p(-1,-1,1),p(-1,1,1),p(-1,1,-1)),...quad(p(-1,1,1),p(1,1,1),p(1,1,-1),p(-1,1,-1)),...quad(p(-1,-1,-1),p(1,-1,-1),p(1,-1,1),p(-1,-1,1))]}
function tube(rt,rb,h,n=10){const o=[],q=(r,y,i)=>[Math.sin(i/n*6.2832)*r,y,Math.cos(i/n*6.2832)*r];for(let i=0;i<n;i++){const a=q(rb,-h/2,i),b=q(rb,-h/2,i+1),c=q(rt,h/2,i+1),d=q(rt,h/2,i);if(rt)o.push(...quad(a,b,c,d),[0,h/2,0],d,c);else o.push(a,b,[0,h/2,0]);o.push([0,-h/2,0],b,a)}return o}
function ball(r,n=2){const t=(1+Math.sqrt(5))/2,V=[[-1,t,0],[1,t,0],[-1,-t,0],[1,-t,0],[0,-1,t],[0,1,t],[0,-1,-t],[0,1,-t],[t,0,-1],[t,0,1],[-t,0,-1],[-t,0,1]],F='0 11 5 0 5 1 0 1 7 0 7 10 0 10 11 1 5 9 5 11 4 11 10 2 10 7 6 7 1 8 3 9 4 3 4 2 3 2 6 3 6 8 3 8 9 4 9 5 2 4 11 6 2 10 8 6 7 9 8 1'.split(' '),o=[];
  for(let f=0;f<60;f+=3){const [A,B,C]=[V[F[f]],V[F[f+1]],V[F[f+2]]],g=(i,j)=>norm([0,1,2].map(k=>A[k]+(B[k]-A[k])*i/n+(C[k]-A[k])*j/n)).map(v=>v*r);for(let i=0;i<n;i++)for(let j=0;j<n-i;j++){o.push(g(i,j),g(i+1,j),g(i,j+1));if(i+j<n-1)o.push(g(i+1,j),g(i+1,j+1),g(i,j+1))}}return o}
function ring3(R,r,n=20,m=7){const o=[],q=(i,j)=>{const a=i/n*6.2832,b=j/m*6.2832;return [(R+r*Math.cos(b))*Math.cos(a),(R+r*Math.cos(b))*Math.sin(a),r*Math.sin(b)]};for(let i=0;i<n;i++)for(let j=0;j<m;j++)o.push(...quad(q(i,j),q(i+1,j),q(i+1,j+1),q(i,j+1)));return o}
const rgb=h=>{if(h.length===4)h='#'+[...h.slice(1)].map(c=>c+c).join('');const v=parseInt(h.slice(1),16);return [v>>16,v>>8&255,v&255].map(c=>c/255)};
// glow: how much of its own colour a face keeps at night, when windows and signs are lit.
class Part{constructor(){this.d=[];this.kids=[];this.m=Mt(0,0,0)}
  add(tri,col,x=0,y=0,z=0,rx=0,ry=0,rz=0,glow=0,by){let m=mul(Mt(x,y,z),mul(Mx(rx),mul(My(ry),Mz(rz))));if(by)m=mul(by,m);const c=typeof col==='function'?null:rgb(col);for(let i=0;i<tri.length;i+=3){const [a,b,e]=[at3(m,tri[i]),at3(m,tri[i+1]),at3(m,tri[i+2])],n=norm(cross(b.map((v,k)=>v-a[k]),e.map((v,k)=>v-a[k]))),k=c||col(a,b,e);for(const p of [a,b,e])this.d.push(...p,...n,...k,glow)}return this}
  kid(move){const p=new Part();p.move=move;this.kids.push(p);return p}
  load(){this.vao=gl.createVertexArray();gl.bindVertexArray(this.vao);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(this.d),gl.STATIC_DRAW);[3,3,3,1].reduce((o,n,i)=>{gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,40,o*4);return o+n},0);this.n=this.d.length/10;this.d=null;for(const k of this.kids)k.load();return this}
  draw(m){m=mul(m,this.m);if(this.n){gl.bindVertexArray(this.vao);gl.uniformMatrix4fv(U3.m,false,m);gl.drawArrays(gl.TRIANGLES,0,this.n)}for(const k of this.kids){k.m=k.move(still()?.6:time);k.draw(m)}}}

// ---------- The planet and its buildings ----------
const LAND={pc:[.2,0],vr:[.5,.98],apps:[-.3,1.75],models:[.42,2.65],test:[-.1,3.35],music:[.3,4.15],comics:[.45,5.2],home:[-.42,5.0]};
const WHERE={'PC Games':'pc','PCVR Games':'vr','Pirated PC Apps':'apps','3D Printer Models':'models',Testing:'test',Music:'music',Comics:'comics'};
const dir=(la,lo)=>[Math.cos(la)*Math.sin(lo),Math.sin(la),Math.cos(la)*Math.cos(lo)];
const seat=(d,h,s)=>{const e=norm(cross([0,1,0],d)),z=cross(e,d);return mul(new Float32Array([...e,0,...d,0,...z,0,d[0]*h,d[1]*h,d[2]*h,1]),Ms(s))};
const DARK='#23203f',LAMP='#ffd98a';
const MAKE={
pc(g){g.add(box(.5,.72,.42),'#ff6b57',0,.36,0).add(box(.4,.28,.03),'#17324a',0,.5,.215,0,0,0,.7).add(box(.5,.06,.2),'#ffd9a0',0,.3,.28,.3).add(tube(.02,.02,.1),DARK,-.12,.38,.28).add(ball(.04),'#ffcf4a',-.12,.45,.28).add(ball(.03),'#22b8cf',.08,.35,.32,0,0,0,.8).add(ball(.03),'#4cc56a',.16,.35,.32,0,0,0,.8).add(box(.58,.14,.46),'#fff6df',0,.78,0,0,0,0,.95);g.kid(t=>Mt(Math.sin(t*3)*.13,.5+Math.abs(Math.cos(t*4))*.07,.235)).add(box(.1,.06,.02),'#8dffcf',0,0,0,0,0,0,1)},
vr(g){g.add(tube(.36,.42,.1,16),'#fff',0,.05,0).add(ball(.32,4),'#fff0d6',0,.42,0).add(box(.56,.26,.3),'#3f7fe0',0,.46,.2).add(box(.46,.16,.02),'#7fe9ff',0,.46,.36,0,0,0,.9).add(ring3(.33,.035),'#24589f',0,.46,0,Math.PI/2);g.kid(t=>mul(Mt(0,.46,0),My(t*1.2))).add(box(.09,.09,.09),'#ffcf4a',.62,0,0,0,0,0,.7).add(ball(.06),'#ff6b57',-.6,.1,0,0,0,0,.7)},
apps(g){g.add(box(.6,.36,.44),'#22b8cf',0,.18,0).add(tube(0,.48,.26,4),DARK,0,.49,0,0,Math.PI/4).add(box(.14,.22,.02),LAMP,0,.11,.23,0,0,0,1).add(box(.1,.1,.02),LAMP,-.2,.2,.23,0,0,0,1).add(box(.1,.1,.02),LAMP,.2,.2,.23,0,0,0,1);const w=g.kid(t=>mul(Mt(.36,.55,.1),Mz(t)));w.add(tube(.17,.17,.07,12),'#ffcf4a',0,0,0,Math.PI/2);for(let i=0;i<8;i++){const a=i*Math.PI/4;w.add(box(.08,.08,.07),'#ffcf4a',Math.cos(a)*.19,Math.sin(a)*.19,0,0,0,a)}w.add(tube(.06,.06,.09),DARK,0,0,0,Math.PI/2)},
models(g){g.add(box(.62,.08,.5),DARK,0,.04,0).add(box(.05,.72,.05),'#ff9ac1',-.27,.42,0).add(box(.05,.72,.05),'#ff9ac1',.27,.42,0).add(box(.6,.06,.07),'#ff9ac1',0,.79,0);const k=t=>Math.min(1,(t*.22)%1*1.3);g.kid(t=>Mt(Math.sin(t*6)*.16,.33+.32*k(t),.02)).add(box(.1,.12,.1),'#fff').add(tube(.03,.01,.05),'#ff6b57',0,-.08,0,0,0,0,1);g.kid(t=>mul(Mt(0,.09+.16*k(t),.02),mul(My(t*.5),Ms(.15+k(t)*.95)))).add(ring3(.12,.045,14),'#ffcf4a',0,0,0,0,0,0,.35)},
test(g){g.add(tube(.3,.36,.08,14),'#8fa1b3',0,.04,0).add(tube(.11,.14,.5,10),'#f4f1e6',0,.42,0).add(tube(0,.11,.24,10),'#ff6b57',0,.79,0).add(ball(.055),'#7fe9ff',0,.5,.11,0,0,0,1);for(let i=0;i<3;i++)g.add(box(.02,.24,.16),'#ff6b57',0,.22,.17,0,0,0,0,My(i*2.0944));g.add(box(.05,.7,.05),'#ffa726',-.27,.42,-.06).add(box(.2,.03,.03),'#ffa726',-.17,.66,-.06);g.kid(t=>mul(Mt(-.27,.8,-.06),Ms(Math.sin(t*4)>0?1:.6))).add(ball(.035),'#ff4a3a',0,0,0,0,0,0,1)},
music(g){for(const x of [-.24,.24]){g.add(box(.32,.62,.28),'#3b3866',x,.31,0);const k=t=>1+Math.max(0,Math.sin(t*7))*.22;g.kid(t=>mul(Mt(x,.2,.15),Ms(k(t),k(t),1))).add(tube(.11,.11,.03,18),'#ffa726',0,0,0,Math.PI/2,0,0,.6);g.kid(t=>mul(Mt(x,.45,.15),Ms(2-k(t),2-k(t),1))).add(tube(.06,.06,.03,14),'#fff',0,0,0,Math.PI/2,0,0,.4)}for(let i=0;i<3;i++)g.kid(t=>{const k=(t*.35+i/3)%1;return mul(Mt(Math.sin(k*6+i*2)*.25,.6+k*.75,.05),Ms(Math.sin(k*Math.PI)*1.2+.001))}).add(ball(.055),'#ff6b57',0,0,0,0,0,0,.9).add(box(.018,.19,.018),'#ff6b57',.045,.1,0,0,0,0,.9).add(box(.08,.03,.018),'#ff6b57',.08,.19,0,0,0,0,.9)},
comics(g){g.add(box(.66,.32,.34),'#4cc56a',0,.16,0);for(let i=0;i<6;i++)g.add(box(.12,.04,.42),i%2?'#fff':'#ff6b57',-.3+i*.12,.68,.04,.25,0,0,.25);g.add(box(.04,.36,.04),DARK,-.31,.5,-.12).add(box(.04,.36,.04),DARK,.31,.5,-.12);['#ffcf4a','#ff6b57','#3f7fe0','#22b8cf'].forEach((c,i)=>g.kid(t=>Mt(-.22+i*.15,.4+Math.max(0,Math.sin(t*2.4+i*1.4))*.06,.12)).add(box(.12,.17,.02),c,0,0,0,-.25,0,0,.55))},
home(g){g.add(box(.46,.34,.4),'#fff0d6',0,.17,0).add(tube(0,.42,.28,4),'#ff6b57',0,.48,0,0,Math.PI/4).add(box(.1,.2,.02),'#a8683f',0,.1,.205).add(box(.1,.1,.02),LAMP,-.15,.2,.205,0,0,0,1).add(box(.1,.1,.02),LAMP,.15,.2,.205,0,0,0,1);g.kid(t=>mul(Mt(0,.85+Math.sin(t*2)*.04,0),My(t))).add(ball(.09,1),'#ffcf4a',0,0,0,0,0,0,1)}};
let world=null,sky=null,plane=null;const places={};
function build3D(){let sd=77;const rnd=()=>(sd=sd*16807%2147483647)/2147483647,spots=Object.values(LAND).map(l=>dir(...l));
  const high=v=>spots.some(s=>away(v,s)<.5)||Math.sin(v[0]*3.1+1)*Math.cos(v[1]*2.7)+Math.sin(v[2]*3.7+v[0]*2)*.7>.15?.13:-.08;
  world=new Part();world.add(ball(1,11).map(v=>v.map(a=>a*(2+high(v)))),(a,b,c)=>rgb([a,b,c].reduce((s,p)=>s+Math.hypot(...p),0)/3>2.1?(rnd()<.5?'#8fd16a':'#80c65f'):'#f5e2a0'));world.add(ball(2.03,11),'#3aa6e8');
  for(let i=0,n=0;i<1500&&n<130;i++){const d=norm([rnd()*2-1,rnd()*2-1,rnd()*2-1]);if(high(d)<0||spots.some(s=>away(d,s)<.34))continue;n++;const m=seat(d,2.12,.6+rnd()*.7),a=(t,c,y,g=0,x=0,z=0,ry=0)=>world.add(t,c,x,y,z,0,ry,0,g,m),k=rnd();
    if(k<.42){a(tube(.025,.03,.12,6),'#a8683f',.06);a(tube(0,.12,.26,7),rnd()<.5?'#2f9e62':'#3cb371',.24);a(tube(0,.09,.2,7),'#48c07f',.36)}else if(k<.66){a(tube(.02,.03,.14,6),'#a8683f',.07);a(ball(.12),rnd()<.4?'#ff9ac1':'#5cc26e',.22)}else if(k<.92){a(box(.15,.13,.13),rnd()<.5?'#fff0d6':'#ffd9a0',.065);a(tube(0,.14,.1,4),rnd()<.5?'#ff6b57':'#2f6fd0',.18,0,0,0,Math.PI/4);a(box(.035,.045,.01),LAMP,.07,1,-.035,.066);a(box(.035,.045,.01),LAMP,.07,1,.035,.066);a(box(.01,.045,.04),LAMP,.07,1,.076)}else a(ball(.07,1),'#c9bfae',.02)}
  world.load();for(const k in LAND){const g=new Part();MAKE[k](g);g.load();g.d0=dir(...LAND[k]);g.big=1.12;places[k]=g}
  sky=new Part();for(let i=0;i<9;i++){const m=seat(dir((rnd()-.5)*1.9,i*.7+rnd()*.3),2.95+rnd()*.25,1);for(let j=0;j<4;j++)sky.add(ball(.11+rnd()*.1),'#ffffff',(j-1.5)*.15,rnd()*.06,rnd()*.1,0,0,0,0,m)}sky.load();
  plane=new Part();plane.add(tube(.05,.09,.42,8),'#ff6b57',0,0,0,Math.PI/2).add(box(.62,.03,.13),'#fff',0,.02,.03).add(box(.22,.02,.08),'#fff',0,.02,-.19).add(ball(.03),'#ff4a3a',-.31,.04,.03,0,0,0,1).add(ball(.03),'#5dff9b',.31,.04,.03,0,0,0,1);plane.kid(t=>mul(Mt(0,0,.23),Mz(t*20))).add(box(.24,.03,.015),DARK);plane.load()}

// ---------- The graphics card's part ----------
const cv=$('c');let gl=null,P3,U3={},PC,UC={},PS,US={},qv,sv,blank,W=1,H=1,DPR=1,time=0,CX=0,CY=0,R=1,T0=130;
const V3=`#version 300 es
layout(location=0)in vec3 p;layout(location=1)in vec3 n;layout(location=2)in vec3 c;layout(location=3)in float e;uniform mat4 m;uniform vec4 v;out vec3 k,q;out float g;void main(){vec4 w=m*vec4(p,1.);q=normalize(mat3(m)*n);k=c;g=e;float s=v.z-w.z;gl_Position=vec4(w.x*v.z/v.x,w.y*v.z/v.y+v.w*s,(-w.z/v.z)*s*.5,s);}`,
F3=`#version 300 es
precision highp float;in vec3 k,q;in float g;uniform vec3 l,a,s,r;uniform float o;out vec4 f;void main(){vec3 n=normalize(q);float d=max(dot(n,l),0.),e=pow(1.-max(n.z,0.),2.5);vec3 c=k*(a+s*d)+r*e*(.35+.65*max(n.y*.5+.5,0.));f=vec4(mix(c,k,g*o),1.);}`,
VC=`#version 300 es
in vec2 p;uniform vec4 b;uniform vec3 w;out vec2 u;void main(){u=p+.5;vec2 x=b.xy+p*b.zw*vec2(1.,-1.);x.x+=p.y*b.w*w.z;gl_Position=vec4(x.x/w.x*2.-1.,1.-x.y/w.y*2.,0.,1.);u.y=1.-u.y;}`,
FC=`#version 300 es
precision highp float;uniform sampler2D t;uniform vec4 b,z;uniform vec3 n,h;uniform float r;in vec2 u;out vec4 f;void main(){vec2 q=abs((u-.5)*b.zw)-b.zw*.5+r;float d=length(max(q,0.))+min(max(q.x,q.y),0.)-r;vec3 c=mix(n,texture(t,u).rgb,z.x);c=mix(c,n,z.z);c=mix(c,h,z.w*smoothstep(-5.,-4.,d));f=vec4(c,z.y*clamp(.5-d,0.,1.));}`,
VS=`#version 300 es
in vec3 p;uniform float t,d;uniform vec2 o;out float a;void main(){gl_Position=vec4(fract(p.xy+o*(.3+p.z))*2.-1.,0.,1.);gl_PointSize=(1.+p.z*2.2)*d;a=(.35+.65*p.z)*(.72+.28*sin(t*(.6+p.z)+p.x*90.));}`,
FS=`#version 300 es
precision highp float;in float a;uniform vec3 c;out vec4 f;void main(){f=vec4(c,a*smoothstep(.5,.3,length(gl_PointCoord-.5)));}`;
function glInit(){gl=cv.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'high-performance'});if(!gl)return false;
  const prog=(v,f,u,names)=>{const p=gl.createProgram();for(const [k,s] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){const o=gl.createShader(k);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(o));gl.attachShader(p,o)}gl.bindAttribLocation(p,0,'p');gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p)||'link');for(const n of names)u[n]=gl.getUniformLocation(p,n);return p};
  P3=prog(V3,F3,U3,['m','v','l','a','s','r','o']);PC=prog(VC,FC,UC,['b','w','t','z','n','h','r']);PS=prog(VS,FS,US,['t','d','o','c']);
  const flat=(a,n)=>{const v=gl.createVertexArray();gl.bindVertexArray(v);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(a),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,n,gl.FLOAT,false,0,0);return v};
  qv=flat([-.5,-.5,.5,-.5,-.5,.5,.5,.5],2);sv=flat(Array.from({length:2100},(_,i)=>i%3===2?Math.random()**4:Math.random()),3);
  blank=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,blank);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);build3D();return true}
cv.addEventListener('webglcontextlost',e=>{e.preventDefault();noWall=STAGE.none;show()});
let SKY=null;
function paintMode(){document.documentElement.classList.toggle('light',light);SKY=light?{bg:rgb('#ffcf4a'),blank:rgb('#ffe08a'),amb:[.66,.6,.55],sun:[.5,.48,.42],rim:[.1,.08,0],glow:.15}:{bg:rgb('#0c1a2b'),blank:rgb('#1a3048'),amb:[.17,.24,.38],sun:[.5,.6,.72],rim:[.1,.24,.36],glow:1}}

// ---------- The orbits: a few long rings round the planet. The front of a ring runs below it, the back passes behind it. ----------
const WIDTH={wide:262,square:178,tall:164},TILT=.42,CT=Math.cos(TILT),ST=Math.sin(TILT);let PW=1,PH=1,TW=300,DIST=1,rings=[],need=1,spin=0,vs=0;
const orbit=[];
function size(){W=Math.max(1,innerWidth);H=Math.max(1,innerHeight);DPR=Math.min(2,devicePixelRatio||1,Math.max(1,5120/W));const s=(place&&place.shape)||'wide',k=Math.max(.72,Math.min(1.15,H/1000));PW=Math.round(WIDTH[s]*k);PH=Math.round(PW*RATIO[s]);T0=place&&place.view==='library'&&place.crumbs.length?166:122;
  const A=H-T0;R=A*(s==='wide'?.235:.2);CX=W/2;CY=T0+A*.055+R*1.22;DIST=A*1.15;
  const gap=16*k+4,y0=CY+R*.86,n=Math.max(1,Math.min(5,Math.floor((H-14-y0+PH/2)/(PH+gap)+.2))),spread=(H-14-PH/2-y0)/Math.max(1,n-1);
  rings=Array.from({length:n},(_,j)=>{const F=n>1?y0-CY+Math.min(spread,(PH+gap)*1.4)*j:Math.min(H-24-PH/2,y0+PH*.3)-CY,b=F*DIST/(DIST*ST+F*CT),big=DIST/(DIST-b*CT),out=(W/2-PW*.42)*Math.sqrt(1-(b*CT/DIST)**2),a=Math.max(R*1.12+PW*.5+j*PW*.4,out*(n>1?.5+.5*j/(n-1):.85));return {j,a,b,w:PW/big,h:PH/big}});
  for(const r of rings){const N=1440,L=[0];let x0,y0;for(let i=0;i<=N;i++){const p=spot(r,i/N*Math.PI*2);if(i)L.push(L[i-1]+Math.max(Math.abs(p.x-x0)/(p.w+gap*p.s/2+3),Math.abs(p.y-y0)/(p.h+gap*p.s/2+3)));x0=p.x;y0=p.y}r.L=L;r.len=L[N];r.n=Math.max(1,Math.floor(r.len));let q=0;for(let i=0;i<=N;i++){const p=spot(r,i/N*Math.PI*2);if(p.x-PW/2<14||i<N/4)q=L[i]}r.f0=q;r.f1=r.len-q}
  need=rings.reduce((a,r)=>a+r.n,0);
  const tw=Math.min(640,Math.round(PW*DPR*1.1));if(tw!==TW||s!==size.s){TW=tw;size.s=s;dropAll()}
  if(gl){cv.width=Math.round(W*DPR);cv.height=Math.round(H*DPR);gl.viewport(0,0,cv.width,cv.height)}deal();wake()}
// Where angle t of a ring is on screen: 0 is the far side, then left, front and right.
function spot(r,t){const z=-Math.cos(t)*r.b*CT,s=DIST/(DIST-z);return {x:CX-Math.sin(t)*r.a*s,y:CY-Math.cos(t)*r.b*ST*s,w:r.w*s,h:r.h*s,s,z}}
const angle=(r,u)=>{const L=r.L;let a=0,b=L.length-1;while(b-a>1){const m=a+b>>1;if(L[m]<=u)a=m;else b=m}return (a+(u-L[a])/(L[b]-L[a]||1))/(L.length-1)*Math.PI*2};
// Titles go round the rings in turn, by how much each ring holds. A ring with fewer titles than room closes up into one evenly spaced loop.
function deal(){for(const r of rings)r.l=[];const low=rings[rings.length-1],one=low&&pool.length<=low.f1-low.f0;for(const it of pool){let best=one?low:rings[0];if(!one)for(const r of rings)if(r.l.length/r.n<best.l.length/best.n)best=r;best.l.push(it)}
  for(const r of rings){r.loop=r.l.length<=r.n;r.step=r.loop?r.len/Math.max(1,r.l.length):r.len/r.n;r.few=pool.length&&r.l.length*1.02<(r.f1-r.f0)+1}}
function layout(){orbit.length=0;const k0=rings[0]?rings[0].n:1;for(const r of rings){const n=r.l.length;if(!n)continue;
    if(r.few){const u0=(r.f0+r.f1)/2-(n-1)/2;for(let i=0;i<n;i++)push(r,i,u0+i,1);continue}   // a handful: side by side in front, standing still
    const o=spin*r.n/k0-r.f0/r.step,c=Math.floor(r.len/r.step+.001);for(let i=Math.ceil(o);i<o+c;i++){const u=(i-o)*r.step;push(r,i,u,r.loop?1:Math.min(1,Math.max(0,Math.min(u,r.len-u)*1.4)))}}
  orbit.sort((a,b)=>a.z-b.z)}
function push(r,i,u,a){const c=spot(r,angle(r,mod(u,r.len)));c.id=r.j+'.'+i;c.r=r;c.i=i;c.a=a;c.it=r.l[mod(i,r.l.length)];orbit.push(c)}
const moving=()=>rings.some(r=>!r.few&&r.l&&r.l.length);

// ---------- Pictures ----------
const tex=new Map(),asked=new Set(),bare=new Set(),jobs=[],hov=new Map();let frameNo=0;
function dropAll(){for(const v of tex.values())gl&&gl.deleteTexture(v.t);tex.clear();asked.clear();for(const j of jobs)if(j.bmp)j.bmp.close();jobs.length=0}
function hang(it,bmp){oc.width=TW;oc.height=Math.round(TW*PH/PW);paint(ox,oc.width,oc.height,it,bmp);const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,oc);gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);const old=tex.get(it.k);if(old)gl.deleteTexture(old.t);tex.set(it.k,{t,at:time,used:frameNo})}
function feed(){const t0=performance.now();for(let i=0;i<3&&jobs.length&&(!i||performance.now()-t0<4);i++){const j=jobs.shift();asked.delete(j.it.k);if(j.bmp||!tex.has(j.it.k))hang(j.it,j.bmp);if(j.bmp)j.bmp.close();else bare.add(j.it.k)}
  if(Math.abs(vs)>9||asked.size>40)return;const want=[];for(let i=orbit.length-1;i>=0;i--){const it=orbit[i].it,k=it.k;if(tex.has(k)||asked.has(k))continue;if(!it.c||bare.has(k)){if(jobs.length<60){asked.add(k);jobs.push({it,bmp:null})}continue}want.push(k);asked.add(k);if(want.length>=24)break}
  if(want.length)send('covers',{ks:want,w:TW});
  const cap=Math.max(160,Math.round(need*1.8));if(tex.size>cap){const old=[...tex].sort((a,b)=>a[1].used-b[1].used);for(const [k,v] of old.slice(0,tex.size-cap)){if(v.used>=frameNo-1)break;gl.deleteTexture(v.t);tex.delete(k)}}}

// ---------- One picture of the whole scene ----------
let ry=0,rx=.2,cur=null,over=null,overAt='',ptr=null,quietPtr=0,drag=null,moved=0,sel=null,raf=0,last=0,secAt=0,secN=0,fps;
// turned: the member turned the planet by hand, and it stays so until they go somewhere else (turned.at = the place then).
let turned=null,turnV=[0,0];
const onGlobe=(x,y)=>Math.hypot(x-CX,y-CY)<R*1.12&&!pick(x,y);
const near=(a,b)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a));
const here=()=>!place?null:place.view==='mylist'?'home':place.view==='library'?WHERE[place.section]||null:null;
const canRun=()=>gl&&wallOn()&&shown&&!sheet&&!covered;
const wake=()=>{if(!raf&&canRun()){last=0;raf=requestAnimationFrame(tick)}};
let turnM=Mt(0,0,0);
function draw3D(){gl.useProgram(P3);gl.enable(gl.DEPTH_TEST);gl.enable(gl.CULL_FACE);gl.uniform4f(U3.v,W/2,H/2,DIST*1.35,1-CY/H*2);gl.uniform3fv(U3.l,norm(light?[-.45,.65,.6]:[-.62,.55,.55]));gl.uniform3fv(U3.a,SKY.amb);gl.uniform3fv(U3.s,SKY.sun);gl.uniform3fv(U3.r,SKY.rim);gl.uniform1f(U3.o,SKY.glow);
  const k=R/2.12,base=Ms(k);turnM=mul(base,mul(Mx(rx),My(ry)));world.draw(turnM);for(const n in places){const g=places[n];g.draw(mul(turnM,seat(g.d0,2.12,g.big)))}
  const t=still()?1:time;sky.draw(mul(base,mul(Mx(rx*.6),My(ry*.6+t*.05))));plane.draw(mul(base,mul(Mx(.45),mul(Mz(.3),mul(My(-t*.5),Mt(3.05,0,0))))));gl.disable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE)}
function drawCards(from,to,s){let busy=false;gl.useProgram(PC);gl.enable(gl.BLEND);gl.bindVertexArray(qv);gl.uniform3f(UC.w,W,H,s?0:Math.max(-.22,Math.min(.22,-vs*.018)));gl.uniform3fv(UC.n,SKY.blank);gl.uniform3fv(UC.h,rgb(light?'#23203f':'#ffcf4a'));
  for(let i=from;i<to;i++){const c=orbit[i],h=c.lit,x=tex.get(c.it.k);let o=0;if(x){x.used=frameNo;o=s?1:Math.min(1,(time-x.at)/.4);if(o<1)busy=true}const g=1+h*(.12+.5*Math.max(0,1-c.w/PW)),w=c.w*g,hh=c.h*g;gl.bindTexture(gl.TEXTURE_2D,x?x.t:blank);gl.uniform4f(UC.b,c.x,c.y-h*6,w,hh);gl.uniform1f(UC.r,Math.min(w,hh)*.12);gl.uniform4f(UC.z,o,c.a,(1-h)*Math.max(0,Math.min(.6,(.92-c.w/PW)*.95)),h>.02?h:0);gl.drawArrays(gl.TRIANGLE_STRIP,0,4)}
  gl.disable(gl.BLEND);return busy}
function tick(now){raf=0;if(!canRun())return;const dt=last?Math.min(.05,(now-last)/1000):.016;if(!last){secAt=now;secN=0}last=now;time+=dt;frameNo++;secN++;if(now-secAt>=1000){fps=secN*1000/(now-secAt);secAt=now;secN=0}
  const s=still(),drift=!s&&!drag&&!over&&!sel&&now-quietPtr>1200&&document.activeElement!==$('q')&&moving();
  if(!drag||drag[3]){vs+=((drift?.16:0)-vs)*(1-Math.pow(.05,dt));if(Math.abs(vs)<.004&&!drift)vs=0}if(!moving())vs=0;spin+=vs*dt;
  // The planet turns to show the place you are in; on the first page it just keeps turning.
  const at=here(),e=s?1:1-Math.pow(.03,dt);let busy=false;if(turned&&(turned.at!==at||(!at&&!s&&!drag&&now-turned.t>6000)))turned=null;
  if(turned){if(!drag){ry+=turnV[0]*dt;rx=Math.max(-1.35,Math.min(1.35,rx+turnV[1]*dt));const f=s?0:Math.pow(.12,dt);turnV=turnV.map(v=>Math.abs(v*f)<.01?0:v*f);if(turnV[0]||turnV[1])busy=true}}
  else if(at){const ty=near(ry,-LAND[at][1]),tx=LAND[at][0]-.78;ry+=(ty-ry)*e+(s?0:vs*dt*.05);rx+=(tx-rx)*e;if(Math.abs(ty-ry)+Math.abs(tx-rx)>.002)busy=true}else{if(!s)ry-=dt*(.09+vs*.1);rx+=(.08-rx)*e}
  for(const n in places){const g=places[n],to=n===overAt?1.55:n===at?1.42:1.12;g.big+=(to-g.big)*(s?1:Math.min(1,dt*9));if(Math.abs(to-g.big)>.004)busy=true}
  layout();feed();if(ptr&&!drag)point();
  for(const c of orbit){let h=hov.get(c.id)||0;const to=(over&&over.id===c.id&&!drag)||(sel&&sel===c.id)?1:0;if(h||to){h=s?to:h+(to-h)*Math.min(1,dt*12);if(!to&&h<.01){hov.delete(c.id);h=0}else hov.set(c.id,h);if(Math.abs(to-h)>.01)busy=true}c.lit=h}
  let lift=orbit.findIndex(c=>c.lit>.5);if(lift>=0)orbit.push(...orbit.splice(lift,1));
  gl.clearColor(...SKY.bg,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  if(!light){gl.useProgram(PS);gl.enable(gl.BLEND);gl.bindVertexArray(sv);gl.uniform1f(US.t,s?0:time);gl.uniform1f(US.d,DPR);gl.uniform2f(US.o,spin*-.004,0);gl.uniform3f(US.c,1,.96,.85);gl.drawArrays(gl.POINTS,0,700);gl.disable(gl.BLEND)}
  let m=orbit.findIndex(c=>c.z>=0);if(m<0)m=orbit.length;busy=drawCards(0,m,s)||busy;draw3D();busy=drawCards(m,orbit.length,s)||busy;
  if(!s||busy||drag||vs||jobs.length)raf=requestAnimationFrame(tick);else{fps=undefined;last=0}}
setInterval(()=>{send('beat',fps===undefined||!raf?{}:{fps:Math.round(fps)});fps=undefined},1000);

// ---------- Mouse and keys ----------
function pick(px,py){for(let i=orbit.length-1;i>=0;i--){const c=orbit[i];if(c.a<.4||(c.z<0&&Math.hypot(c.x-CX,c.y-CY)<R*1.02&&Math.hypot(px-CX,py-CY)<R*1.05))continue;if(Math.abs(px-c.x)<=c.w/2&&Math.abs(py-c.y)<=c.h/2)return c}return null}
function pickPlace(px,py){let best='',bd=R*.24;for(const n in places){const g=places[n],p=at3(turnM,g.d0.map(v=>v*2.55)),D=DIST*1.35,s=D/(D-p[2]);if(p[2]<R*.1)continue;const d=Math.hypot(px-CX-p[0]*s,py-CY+p[1]*s);if(d<bd){bd=d;best=n}}return best&&idOf(best)?best:''}
const idOf=n=>n==='home'?'home':((place&&place.sections||[]).find(s=>WHERE[s.id]===n&&!s.full)||{}).id;
function point(){const o=pick(ptr.x,ptr.y),a=o?'':pickPlace(ptr.x,ptr.y);if((o&&o.id)!==(over&&over.id)||a!==overAt){over=o;overAt=a;cv.classList.toggle('on',!!(o||a))}else over=o;label(o?o.it:a?{t:a==='home'?T('My List'):idOf(a)}:null,ptr.x,ptr.y)}
cv.onpointerdown=e=>{if(e.button)return;drag=[e.clientX,e.clientY,performance.now(),onGlobe(e.clientX,e.clientY)];moved=0;turnV=[0,0];cv.setPointerCapture(e.pointerId);cv.classList.add('d');wake()};
cv.onpointermove=e=>{const now=performance.now();quietPtr=now;sel=null;ptr={x:e.clientX,y:e.clientY};if(drag){const dx=e.clientX-drag[0],d=Math.max(.008,(now-drag[2])/1000);moved+=Math.abs(dx)+Math.abs(e.clientY-drag[1]);if(moved>6)label(null);if(drag[3]){if(moved>6){const a=dx/R,b=(e.clientY-drag[1])/R;turned={at:here(),t:now};ry+=a;rx=Math.max(-1.35,Math.min(1.35,rx+b));turnV=[turnV[0]+(a/d-turnV[0])*.4,turnV[1]+(b/d-turnV[1])*.4]}}else{const c=-dx/(PW+18);if(moving()){spin+=c;vs+=(c/d-vs)*.4}}drag=[e.clientX,e.clientY,now,drag[3]]}wake()};
const drop=e=>{if(!drag)return;if(performance.now()-drag[2]>90){vs=0;turnV=[0,0]}if(still())turnV=[0,0];if(turned)turned.t=performance.now();drag=null;cv.classList.remove('d');if(e&&moved<7){vs=0;const c=pick(e.clientX,e.clientY),a=c?'':pickPlace(e.clientX,e.clientY);if(c)openTitle(c.it,e.clientX,e.clientY);else if(a){clearFind();if(a==='home')send('view',{view:'mylist'});else send('section',{id:idOf(a)})}}wake()};
cv.onpointerup=drop;cv.onpointercancel=()=>drop();cv.onpointerleave=()=>{ptr=over=null;overAt='';cv.classList.remove('on');label(null);wake()};
cv.addEventListener('wheel',e=>{e.preventDefault();sel=null;const k=e.deltaMode===1?33:1;vs=Math.max(-40,Math.min(40,vs+(e.deltaY+e.deltaX)*k*.024));quietPtr=performance.now();wake()},{passive:false});

// ---------- What the shared part asks of a stage ----------
function stageStart(){try{return glInit()}catch(e){gl=null;throw e}}
const stageKeep=()=>({}),stageRestore=()=>{};
function stageBars(){document.documentElement.classList.toggle('has-crumbs',!$('crumbs').hidden)}
const stageWants=(k,bmp)=>asked.has(k)&&bmp.width===TW;
function stagePic(k,bmp){if(!asked.has(k))return false;const it=pool.find(r=>r.k===k);if(it&&jobs.length<200)jobs.push({it,bmp});else{asked.delete(k);if(bmp)bmp.close()}wake();return true}
const stageSpot=()=>spin,stageDrop=()=>dropAll();
function stageGo(s){spin=s;vs=0}
function stageLeave(){label(null);over=null;overAt=''}
function stagePool(reset){if(reset){spin=still()?0:-6;vs=still()?0:14;hov.clear();over=sel=null;const t=place&&place.view==='library'&&place.crumbs.length?166:122;if(t!==T0)return size()}deal()}
function stageShow(on){cv.hidden=!on}
function stageKey(k){const r0=rings[0];if(!r0||!pool.length)return;const go=d=>{if(moving()){spin+=d;vs=0}wake();return true};if(k==='PageDown'||k==='PageUp'){sel=null;const f=Math.max(1,Math.floor(r0.f1-r0.f0));if(still())return go(k==='PageDown'?f:-f);vs=(k==='PageDown'?1:-1)*f*3.2;wake();return true}
  layout();let c=orbit.find(q=>q.id===sel);const front=q=>q.z>0&&q.x>PW*.4&&q.x<W-PW*.4,nearest=(l,x)=>l.reduce((a,b)=>Math.abs(b.x-x)<Math.abs(a.x-x)?b:a,l[0]);
  if(k==='Enter'&&c){openTitle(c.it,c.x,c.y);return true}const d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[k];if(!d)return;vs=0;quietPtr=performance.now();
  if(!c){c=nearest(orbit.filter(q=>q.r===r0&&q.z>0),CX);if(!c)return}else if(d[1]){const r=rings[c.r.j+d[1]],l=r?orbit.filter(q=>q.r===r&&front(q)):[];if(l.length)c=nearest(l,c.x)}else{let n=orbit.find(q=>q.r===c.r&&q.i===c.i+d[0]);if(n&&!front(n)&&!n.r.few){spin+=d[0]*r0.n/n.r.n;layout();n=orbit.find(q=>q.id===n.id)}if(n)c=n}
  sel=c.id;label(c.it,c.x-60,c.y+c.h/2);wake();return true}
