const lab=$('lab');
function label(it,x,y){lab.classList.toggle('on',!!it);if(!it)return;lab.innerHTML=esc(it.t)+(it.s?`<span>${esc(it.s)}</span>`:'');const w=lab.offsetWidth,h=lab.offsetHeight;lab.style.transform=`translate(${Math.min(W-w-8,x+18)}px,${Math.min(H-h-8,y+22)}px)`}

// ---------- Pictures asked for by the pages below ----------
const waitPic=new Map();const pic=(k,w,fn)=>{const l=waitPic.get(k);if(l){l.push(fn);return}waitPic.set(k,[fn]);send('covers',{ks:[k],w})};
function gotCover({k,bmp}){const l=waitPic.get(k);if(l&&(!bmp||!stageWants(k,bmp))){waitPic.delete(k);for(const f of l)f(bmp);if(bmp)bmp.close();return}if(!stagePic(k,bmp)&&bmp)bmp.close()}

// ---------- One title ----------
// Folders that only lead to what is inside them open at once: Testing's PC and PCVR, and 3D's big categories (canDownload in format.mjs).
const onlyFolder=it=>!!it.d&&place&&place.view==='library'&&!!rows&&rows.includes(it)&&(place.section==='Testing'?!place.crumbs.length&&(it.t==='PC'||it.t==='PCVR'):place.section==='3D Printer Models'&&!(it.b>0&&it.b<=10*1024**3));
function openTitle(it,x,y){if(it.pw){label(null);send('password',{k:it.k});return}if(onlyFolder(it)){label(null);send('open',{k:it.k});return}sheet={it,facts:null,from:document.activeElement};stageLeave();const el=$('sheet');el.style.setProperty('--cx',(x==null?W/2:x)+'px');el.style.setProperty('--cy',(y==null?H/2:y)+'px');
  const shape=(place&&place.view==='library'&&place.shape)||'wide',ph=Math.round(920*RATIO[shape]);
  el.className=it.t.length>26?'long':'';el.setAttribute('aria-label',it.t);
  el.innerHTML=`<button class="btn x" data-a="close">← ${esc(T('Back'))}</button><div class="in"><canvas class="po ${shape}" width="920" height="${ph}"></canvas><div><h2>${esc(it.t)}</h2>${it.of?`<p><span class="tag">+OFME</span> ${esc(T('Online fix included: play online with friends'))}</p>`:''}<p class="note" hidden></p><div class="acts"></div><table></table></div></div>`;
  el.hidden=false;el.scrollTop=0;const c=el.querySelector('canvas'),d=()=>{if(sheet&&sheet.it===it)paint(c.getContext('2d'),920,ph,it,null)};if(it.c)pic(it.k,920,b=>{if(!sheet||sheet.it!==it)return;if(b){c.height=Math.max(300,Math.min(1400,Math.round(920*b.height/b.width)));paint(c.getContext('2d'),920,c.height,{t:it.t},b)}else d()});else d();
  acts();send('title',{k:it.k});el.querySelector('.x').focus()}
function acts(){const {it,facts:f}=sheet,el=$('sheet'),b=(a,l,c)=>`<button class="btn ${c||''}" data-a="${a}">${esc(l)}</button>`;const at=document.activeElement&&document.activeElement.dataset?document.activeElement.dataset.a:'';
  el.querySelector('.acts').innerHTML=(f&&f.go?b('goto',T('Go there'),'go'):'')+(f&&f.read?b('read',T('Read'),'go'):'')+(f&&f.dl?b('download',T('Download')+(it.s?' '+it.s:''),f.read?'':'go'):'')+(it.d?b('list',T(it.m?'Remove from My List':'Add to My List')):'')+(f&&f.look?b('open',T('Look inside'),!f.dl&&!f.go?'go':''):'')+(f&&f.full?b('details',T('Trailer, README and more')):'')+(f&&f.link?b('copylink',T('Copy link')):'');
  if(f){el.querySelector('table').innerHTML=f.facts.map(([k,v])=>`<tr><td>${esc(T(k))}</td><td>${esc(v)}</td></tr>`).join('');const n=el.querySelector('.note');n.hidden=!f.note;n.textContent=f.note||''}
  if(at&&at!=='close'){const e=el.querySelector(`[data-a="${at}"]`);if(e)e.focus()}}
function closeTitle(){if(!sheet)return;const f=sheet.from;sheet=null;$('sheet').hidden=true;$('sheet').innerHTML='';if(f&&f.isConnected&&f!==document.body)f.focus();wake()}
$('sheet').onclick=e=>{const b=e.target.closest('[data-a]');if(!b)return;const a=b.dataset.a,k=sheet.it.k;if(a==='close')return closeTitle();if(a==='goto')seek={q:sheet.it.t,from:placeKey(place)};send(a,{k});if(a==='open'||a==='goto')closeTitle()};

// ---------- List, downloads, messages, bars ----------
function drawList(){const el=$('list');const line=r=>`<button class="ln" data-k="${r.k}"><b>${esc(r.t)}</b>${r.p&&mixed()?`<span class="tag">${r.p}</span>`:''}${r.of?`<span class="tag" title="${esc(T('Online fix included: play online with friends'))}">+OFME</span>`:''}<i>${esc(r.s)}</i></button>`;
  const pk=pickNow();if(!(pk&&pk.rows&&!onlyFound)&&sortNow()==='name'){const g=new Map();for(const r of pool){const c=(r.t[0]||'#').toUpperCase(),l=/[A-ZА-ЯЁÀ-Þ]/.test(c)?c:'#';if(!g.has(l))g.set(l,[]);g.get(l).push(r)}el.innerHTML=[...g].map(([l,a])=>`<h2>${esc(l)}</h2><div class="g">${a.map(line).join('')}</div>`).join('')}
  else{let h='';for(let i=0;i<pool.length;i+=120)h+=`<div class="g">${pool.slice(i,i+120).map(line).join('')}</div>`;el.innerHTML=h}}
const rowOf=k=>pool.find(r=>r.k===k)||(rows||[]).find(r=>r.k===k)||(found&&found.rows||[]).find(r=>r.k===k);
$('list').onclick=e=>{const b=e.target.closest('.ln');if(b){const r=b.getBoundingClientRect();openTitle(rowOf(b.dataset.k),r.left+160,r.top+20)}};
let pvk='';const pv=$('pv');$('list').onpointermove=e=>{const b=e.pointerType!=='touch'&&e.target.closest('.ln'),k=b?b.dataset.k:'';pv.style.transform=`translate(${Math.min(W-320,e.clientX+28)}px,${Math.max(10,Math.min(H-190,e.clientY-70))}px)`;if(k===pvk)return;pvk=k;pv.classList.remove('on');const it=k&&rowOf(k);if(it&&it.c)pic(k,460,bmp=>{if(bmp&&pvk===k){paint(pv.getContext('2d'),460,264,it,bmp);pv.classList.add('on')}})};$('list').onpointerleave=()=>{pvk='';pv.classList.remove('on')};
// The speed limit, as on the App's own Downloads page: any number, or one of the usual ones. place.limit comes from App 7.41.0 on.
function drawSpeed(busy){const b=$('spd'),v=place.limit;b.hidden=!busy||v==null;if(b.hidden||b.dataset.v===String(v))return;const typing=b.contains(document.activeElement)&&document.activeElement.tagName==='INPUT',at=document.activeElement&&document.activeElement.dataset.n;b.dataset.v=v;
  if(!b.firstChild){b.innerHTML=`<span>${esc(T('Speed limit:'))}</span><input inputmode="decimal" maxlength="7" autocomplete="off" aria-label="${esc(T('Download speed limit in MB/s'))}" placeholder="${esc(T('No limit'))}"><span>MB/s</span>`+[0,5,10,20,50].map(n=>`<button class="btn" data-n="${n}">${n||esc(T('No limit'))}</button>`).join('')}
  if(!typing)b.querySelector('input').value=v||'';for(const e of b.querySelectorAll('button')){const on=+e.dataset.n===v;e.classList.toggle('go',on);e.setAttribute('aria-pressed',on)}}
const setSpeed=n=>{if(n!==place.limit)send('speed',{n})};
$('page').addEventListener('change',e=>{if(!e.target.closest('#spd'))return;const n=+e.target.value.trim().replace(',','.');if(!(n>=0)){e.target.value=place.limit||'';return}const r=n?Math.min(10000,Math.max(.1,Math.round(n*10)/10)):0;e.target.value=r||'';setSpeed(r)});
const ACT={pause:'Pause',resume:'Resume',cancel:'Cancel',retry:'Retry',openFolder:'Open folder',openSetup:'Open setup'},cards=new Map();
function drawDownloads(){const el=$('page');if(!el.firstChild){el.innerHTML=`<div class="hd"><h2>${esc(T('Downloads'))}</h2><button class="btn" data-full>${esc(T('All download options'))}</button></div><div id="spd" hidden></div><p id="nod"></p><h3>${esc(T('Under way'))}</h3><div class="dls"></div><h3>${esc(T('Finished'))}</h3><div class="dls"></div>`}
  const box=el.querySelectorAll('.dls'),h3=el.querySelectorAll('h3'),over=d=>d.group==='done'&&!d.acts.includes('retry'),word={paused:'Paused',cancelled:'Cancelled'},groups=[dls.filter(d=>!over(d)),dls.filter(over)];const nod=$('nod');nod.hidden=dls.length>0;nod.textContent=T('No downloads yet');drawSpeed(groups[0].length>0);
  const live=new Set(dls.map(d=>d.k));for(const [k,c] of cards)if(!live.has(k)){c.el.remove();cards.delete(k)}
  groups.forEach((g,i)=>{h3[i].hidden=box[i].hidden=!g.length;g.forEach((d,n)=>{let c=cards.get(d.k);if(!c){const e=document.createElement('article');e.className='dl';e.innerHTML='<div class="prt"><canvas width="460" height="264"></canvas></div><div class="nm"><span></span><em></em></div><p></p><p class="er"></p><div class="acts"></div>';c={el:e,sig:''};cards.set(d.k,c);const x=e.querySelector('canvas').getContext('2d');paint(x,460,264,d,null);
      const get=()=>pic(d.k,460,b=>{if(b)paint(x,460,264,d,b);else if(c.el.isConnected&&(c.tries=(c.tries||0)+1)<5)setTimeout(get,1500)});get()}
    if(box[i].children[n]!==c.el)box[i].insertBefore(c.el,box[i].children[n]||null);const sig=JSON.stringify(d);if(sig===c.sig)return;c.sig=sig;const e=c.el;e.classList.toggle('run',d.group==='running'&&d.st!=='paused');e.querySelector('.prt').style.setProperty('--p',over(d)&&d.st!=='cancelled'?100:d.pct);e.querySelector('.nm span').textContent=d.t+(d.p?' · '+d.p:'');e.querySelector('.nm em').textContent=d.group==='done'?'':d.pct+'%';const ps=e.querySelectorAll('p');ps[0].textContent=[word[d.st]?T(word[d.st]):'',d.a,d.b,d.eta?T('{t} left',{t:d.eta}):''].filter(Boolean).join(' · ');ps[1].textContent=[d.err,d.again].filter(Boolean).join(' ');
    const as=d.acts.join()+(d.again?'+':'');if(as!==c.acts){c.acts=as;e.querySelector('.acts').innerHTML=d.acts.map(a=>`<button class="btn" data-act="${a}" data-k="${d.k}">${esc(T(a==='retry'&&d.again?'Try now':ACT[a]))}</button>`).join('')}})})}
$('page').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.n!=null){$('spd').querySelector('input').value=+b.dataset.n||'';setSpeed(+b.dataset.n)}else if('full' in b.dataset)send('page',{view:'downloads'});else if(b.dataset.act)send('dl',{k:b.dataset.k,act:b.dataset.act})};
const SORTS=[['name','Name'],['pop','Popularity'],['new','Added'],['rel','Released'],['size','Size']];   // the App's own words and order
// Each section keeps its own order (sorts); sort0 and rev0 are the one order for all that a look kept before 7.41.0.
const sortKey=()=>!place?'':place.view==='library'?place.section:place.view;const keepSort=()=>{sorts[sortKey()]=[sort,rev];keep()},readSort=()=>{const s=sorts[sortKey()];[sort,rev]=Array.isArray(s)&&(!s[0]||cmp[s[0]])?[s[0]||'',s[1]===true]:[sort0,rev0]};
const sortNow=()=>sort||(place&&(place.view==='home'||place.view==='mylist')&&!onlyFound?'new':'name');
const cmp={name:(a,b)=>a.t.localeCompare(b.t,undefined,{numeric:true,sensitivity:'base'}),new:(a,b)=>(b.at||0)-(a.at||0),pop:(a,b)=>(b.n||0)-(a.n||0),size:(a,b)=>b.b-a.b,rel:(a,b)=>(b.rl||0)-(a.rl||0)};
// The filter: Home's own lists (trending, Game Radar, Hidden Gems) or a section's categories. The App sends it from version 7.38.6 on.
const fl=document.createElement('select'),mr=document.createElement('button'),turnB=document.createElement('button');turnB.id='rev';turnB.className='pill';$('sort').after(turnB);turnB.onclick=()=>{want=null;rev=!rev;keepSort();repool(true);show()};fl.id='cat';mr.id='more';mr.className='pill';fl.hidden=mr.hidden=true;$('sort').before(fl);$('seg').after(mr);const da2=document.createElement('button');da2.id='dall';da2.className='pill';da2.hidden=true;mr.before(da2);da2.onclick=()=>send('downloadall');
const pickNow=()=>cat&&filters?filters.list.find(f=>f.id===cat):null;
function drawFilter(){const l=filters?filters.list:[];if(cat&&!pickNow())cat='';fl.innerHTML=l.length?`<option value="">${esc(filters.all)}</option>`+l.map(f=>`<option value="${esc(f.id)}">${esc(f.name)} (${(f.rows||f.ks).length})</option>`).join(''):'';fl.value=cat}
fl.onchange=()=>{want=null;cat=fl.value;if(onlyFound||query)clearFind();repool(true);show()};mr.onclick=()=>{if(place)send('page',{view:place.view})};
function repool(reset){const f=onlyFound?null:pickNow(),own=f&&f.rows,ks=f&&f.ks?new Set(f.ks):null;const src=onlyFound&&found&&found.rows?found.rows:own?f.rows:ks?(rows||[]).filter(r=>ks.has(r.k)):(rows||[]);const s=sortNow();pool=own||place&&place.view==='mylist'&&s==='new'&&!onlyFound?src.slice():src.slice().sort((a,b)=>cmp[s](a,b)||cmp.name(a,b));if(rev&&!own)pool.reverse();if(reset)$('list').scrollTop=0;if(tagged!==mixed()){tagged=mixed();stageDrop()}stagePool(reset)}
let tagged=true;
function bars(){const p=place;const b=(v,l,on,x)=>`<button ${x||''} data-v="${v}" ${on?'aria-current="true"':''}>${esc(l)}</button>`;const act=document.activeElement&&$('n').contains(document.activeElement)?document.activeElement.dataset.v+'|'+(document.activeElement.dataset.s||''):'';
  $('n').innerHTML=b('home',T('Everything'),p.view==='home')+p.sections.map(s=>b('sec',s.id,p.view==='library'&&p.section===s.id,`data-s="${esc(s.id)}" ${s.full?`disabled title="${esc(T('Quota used up, try again later'))}"`:''}`)).join('')+b('mylist',T('My List')+(p.saved?' '+p.saved:''),p.view==='mylist')+b('downloads',T('Downloads')+(p.active?' '+p.active:''),p.view==='downloads');
  if(act)for(const e of $('n').children)if(e.dataset.v+'|'+(e.dataset.s||'')===act)e.focus();const cur=$('n').querySelector('[aria-current]');if(cur)cur.scrollIntoView({block:'nearest',inline:'nearest'});
  const c=$('crumbs');c.hidden=!(p.view==='library'&&p.crumbs.length);c.innerHTML=[p.section,...p.crumbs].map((x,i)=>`<button data-i="${i-1}">${i?'/ ':''}${esc(x)}</button>`).join('');
  $('seg').innerHTML=[['wall',STAGE.name],['list','List']].map(([k,l])=>`<button data-m="${k}" aria-pressed="${(noWall?'list':mode)===k}" ${k==='wall'&&noWall?`disabled title="${esc(T(noWall))}"`:''}>${esc(T(l))}</button>`).join('');
  $('sort').value=sortNow();face2($('mo'),T(anim?'Animations on':'Animations off'),'star',anim);face2($('da'),T(light?'Dark mode off':'Dark mode on'),'moon',!light);face2(mr,T('More options'),'dots',true);face2(da2,T('Download all'),'down',true);da2.hidden=!(p.view==='mylist'&&p.all>0&&!onlyFound);turnB.textContent=rev?'↑':'↓';turnB.setAttribute('aria-pressed',rev);bk.disabled=!(p.canBack||onlyFound);fw.hidden=ver<3;fw.disabled=!p.canFwd;document.documentElement.classList.toggle('still',still());const d=p.view==='downloads';$('sort').hidden=turnB.hidden=$('seg').hidden=d;fl.hidden=d||!(filters&&filters.list.length);mr.hidden=d||!newApp;const pk=pickNow();if(pk&&pk.rows&&!onlyFound)$('sort').hidden=turnB.hidden=true;drawTip();stageBars();fit()}
function show(){if(!place)return;bars();const d=place.view==='downloads',wall=wallOn();stageShow(wall);$('list').hidden=d||wall;$('page').hidden=!d;if(!wall)label(null);
  const m=$('msg');let t='';if(!d){if(place.error&&!onlyFound)t=`<div>${esc(place.error)}</div><button class="btn go" data-retry>${esc(T('Try again'))}</button>`;else if(!rows&&!onlyFound)t=`<div>${esc(T('Loading'))}</div>`;else if(!pool.length)t=`<div>${esc(T(onlyFound?'Nothing found':'Nothing here yet'))}</div>`+(onlyFound?`<p class="acts">${watchBtns('btn')}</p>`:'')}
  m.innerHTML=t;m.hidden=!t;if(d)drawDownloads();else if(!wall)drawList();
  if(notice&&!d&&!wall&&!t){const n=document.createElement('p');n.textContent=T(notice);$('list').prepend(n)}wake()}
$('msg').onclick=e=>{watchClick(e);if(e.target.closest('[data-retry]'))send('retry')};
$('n').onclick=e=>{const b=e.target.closest('button');if(!b)return;leftAs=spotNow();clearFind();closeTitle();if(b.dataset.v==='sec')send('section',{id:b.dataset.s});else send('view',{view:b.dataset.v})};
$('crumbs').onclick=e=>{const b=e.target.closest('button');if(b)send('up',{i:+b.dataset.i})};
$('seg').onclick=e=>{const b=e.target.closest('button');if(!b||b.disabled)return;mode=b.dataset.m;notice='';keep();show()};
$('sort').onchange=e=>{want=null;sort=e.target.value;keepSort();repool(true);show()};$('mo').onclick=()=>send('anim');$('da').onclick=()=>{light=!light;keep();send('mode',{light});paintMode();bars();wake()};

// ---------- Search: this page at once, then every section ----------
const q=$('q'),res=$('r');let at=-1,hits=[],qT=0;
const words=s=>s.toLowerCase().split(/\s+/).filter(Boolean);const has=(r,w)=>{const t=r.t.toLowerCase();return w.every(x=>t.includes(x))};
function results(){if(!query){res.hidden=true;return}const w=words(query),near=(rows||[]).filter(r=>has(r,w)),names=new Set(near.map(r=>r.t+'|'+r.p)),far=found&&found.q===query&&found.rows?found.rows.filter(r=>!names.has(r.t+'|'+r.p)):[];const start=r=>r.t.toLowerCase().startsWith(w[0])?0:1;hits=[...near.sort((a,b)=>start(a)-start(b)||cmp.name(a,b)),...far];const loading=!found||found.q!==query||!found.rows;
  res.innerHTML=hits.slice(0,9).map((r,i)=>`<button data-k="${r.k}" class="${i===at?'at':''}"><b>${esc(r.t)}</b><span>${esc([r.p,r.s].filter(Boolean).join(' · '))}</span></button>`).join('')+(hits.length>1?`<button class="all" data-all>${esc(T('Show all {n}',{n:hits.length}))}</button>`:'')+(!hits.length?`<p>${esc(T(loading?'Loading':'Nothing found'))}</p>${loading?'':watchBtns('')}`:'');res.hidden=document.activeElement!==q&&!res.contains(document.activeElement)}
function clearFind(){q.value='';query='';at=-1;found=null;res.hidden=true;send('find',{q:''});if(onlyFound){onlyFound=false;repool(true)}}
function showAll(){if(!hits.length)return;found={q:query,rows:hits.slice()};onlyFound=true;res.hidden=true;repool(true);show();q.blur()}
q.oninput=()=>{want=null;query=q.value.trim();at=-1;if(!query){clearFind();show();return}results();clearTimeout(qT);qT=setTimeout(()=>send('find',{q:query}),200)};q.onfocus=()=>{if(query)results()};
q.onkeydown=e=>{const n=Math.min(9,hits.length);if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(n){at=mod(at+(e.key==='ArrowDown'?1:-1),n);results()}}else if(e.key==='Enter'){if(at>=0&&hits[at]){res.hidden=true;openTitle(hits[at])}else if(hits.length===1){res.hidden=true;openTitle(hits[0])}else showAll()}};
res.onclick=e=>{const b=e.target.closest('button');if(!b||watchClick(e))return;if('all' in b.dataset)showAll();else{const r=hits.find(h=>h.k===b.dataset.k);res.hidden=true;if(r)openTitle(r)}};
addEventListener('pointerdown',e=>{if(!e.target.closest('.s'))res.hidden=true});
addEventListener('mouseup',e=>{if(e.button===3){if(sheet)closeTitle();else goBack()}else if(e.button===4&&!sheet)send('forward')});
addEventListener('keydown',e=>{const k=e.key;
  if((e.ctrlKey||e.metaKey)&&k.toLowerCase()==='k'||(k==='/'&&!/^(INPUT|SELECT)$/.test(e.target.tagName)&&!sheet)){e.preventDefault();q.focus();q.select();return}
  if(k==='Escape'||(e.altKey&&k==='ArrowLeft')){e.preventDefault();if(sheet)closeTitle();else if(!res.hidden)res.hidden=true;else if(query||onlyFound){clearFind();show()}else goBack();return}
  if(e.altKey&&k==='ArrowRight'){e.preventDefault();if(!sheet)send('forward');return}
  if(sheet&&k==='Tab'){const f=[...$('sheet').querySelectorAll('button')],i=f.indexOf(document.activeElement);if(e.shiftKey?i<=0:i===f.length-1){e.preventDefault();f[e.shiftKey?f.length-1:0].focus()}return}
  if(sheet||!wallOn()||/^(INPUT|SELECT|BUTTON)$/.test(e.target.tagName))return;if(stageKey(k))e.preventDefault()});
addEventListener('resize',()=>{size();fit()});calm.addEventListener('change',()=>{bars();wake()});

// ---------- Back, Forward and the place a page was left at ----------
const nv=document.createElement('div');nv.className='seg';nv.id='nv';nv.innerHTML='<button id="bk">←</button><button id="fw">→</button>';document.querySelector('.s').before(nv);const bk=$('bk'),fw=$('fw');
let want=null,leftAs=null,backAt=-1e9,seek=null;const spots=new Map();
function goBack(){backAt=performance.now();send('back')}
bk.onclick=()=>{closeTitle();if(onlyFound){clearFind();show()}else goBack()};fw.onclick=()=>{closeTitle();send('forward')};
// What a page looks like as it is left: its filter, its search, and the first title in view.
function spotNow(){const p=place;if(!p||p.view==='downloads'||!rows)return null;const l=$('list'),s={k:placeKey(p),t:performance.now(),cat,q:onlyFound?query||found.q:'',hits:onlyFound?found.rows:null,at:wallOn()?stageSpot():null};
  if(!wallOn()&&l.scrollTop>0){const e=l.querySelectorAll('.ln');let a=0,b=e.length-1;while(a<b){const m=(a+b)>>1;if(e[m].getBoundingClientRect().bottom>150)b=m;else a=m+1}if(e[a]){s.row=e[a].dataset.k;s.y=e[a].getBoundingClientRect().top}}return s}
function leave(v){const k=placeKey(place),s=leftAs&&leftAs.k===k&&performance.now()-leftAs.t<1500?leftAs:spotNow();leftAs=null;if(s){spots.delete(k);spots.set(k,s);if(spots.size>60)spots.delete(spots.keys().next().value)}
  const back=place&&(v.hop!==undefined?v.hop!==place.hop:performance.now()-backAt<4000);backAt=-1e9;want=back&&spots.get(placeKey(v))||null;if(want)want={...want,t:performance.now()}}
// Puts the page back once its titles are there (and, where one was chosen, its filter). "Go there" ends here too, with a search for the game.
function land(){if(!place||!rows)return;if(seek){if(seek.from===placeKey(place))return;const w=words(seek.q),l=rows.filter(r=>has(r,w));q.value=query=seek.q;found={q:query,rows:l};onlyFound=true;seek=null;want=null;repool(true);show();return}
  const s=want;if(!s)return;if(performance.now()-s.t>8000){want=null;return}if(s.cat&&!(filters&&filters.list.some(f=>f.id===s.cat)))return;want=null;
  if(s.cat){cat=s.cat;fl.value=cat}if(s.hits){q.value=query=s.q;found={q:s.q,rows:s.hits};onlyFound=true;send('find',{q:s.q})}if(s.cat||s.hits){repool(true);show()}
  if(wallOn()){if(s.at!=null){stageGo(s.at);wake()}}else if(s.row){const l=$('list'),e=l.querySelector(`[data-k="${s.row}"]`);if(e){const fix=()=>{l.scrollTop+=e.getBoundingClientRect().top-s.y};e.scrollIntoView();fix();requestAnimationFrame(()=>{fix();requestAnimationFrame(fix)})}}}
// App 7.38.7 and older send some file names with their ending twice.
const tidy=r=>{if(!r.d)r.t=r.t.replace(/(\.[\w.]{1,14})\1$/i,'$1')};

// ---------- Ask to be told about a title, and the App's notes on a section ----------
const watchBtns=c=>ver>=3&&query.length>=3?`<button class="${c}" data-w="watch">${esc(T('Notify me'))}</button><button class="${c}" data-w="watchlist">${esc(T('My watchlist'))}</button>`:'';
function watchClick(e){const b=e.target.closest('[data-w]');if(!b)return false;send(b.dataset.w,b.dataset.w==='watch'?{q:query}:{});return true}
const tip=document.createElement('aside'),tipSeen=new Set();tip.id='tip';tip.hidden=true;$('list').after(tip);
function drawTip(){const t=place.tip||'';tip.hidden=!t||tipSeen.has(t);if(tip.hidden||tip.dataset.t===t)return;tip.dataset.t=t;tip.innerHTML=`<p>${esc(t)}</p><button class="btn">${esc(T('Got it'))}</button>`}
tip.onclick=e=>{if(e.target.closest('button')){tipSeen.add(tip.dataset.t);tip.hidden=true}};

// ---------- Bars that fit the window: long buttons turn into signs, then the lettering gets smaller ----------
const SIGN={down:'M10 2h4v9h5l-7 7-7-7h5zM4 20h16v2H4z',star:'M12 2l2.6 7.4L22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6z',moon:'M14.5 2.5a9.8 9.8 0 1 0 7 12.6A8 8 0 0 1 14.5 2.5z',dots:'M2 12a2.4 2.4 0 1 0 4.8 0 2.4 2.4 0 1 0-4.8 0zm7.6 0a2.4 2.4 0 1 0 4.8 0 2.4 2.4 0 1 0-4.8 0zm7.6 0a2.4 2.4 0 1 0 4.8 0 2.4 2.4 0 1 0-4.8 0z'};
function face2(b,t,i,on){if(b.dataset.l!==t){b.dataset.l=t;b.innerHTML=`<span class="w">${esc(t)}</span><span class="i" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="${SIGN[i]}"/></svg></span>`;b.setAttribute('aria-label',t);b.title=b.dataset.tip||t}b.classList.toggle('no',!on)}
let fitted='';
function fit(){if(!place)return;const n=$('n'),top=document.querySelector('.top'),k=[innerWidth,document.documentElement.className,n.textContent,...[...top.children].map(e=>e.hidden?'-':e.id==='r'||e.className==='s'?'s':e.tagName==='SELECT'?e.value:e.textContent)].join('|');if(k===fitted)return;fitted=k;const d=document.documentElement.dataset;
  const try4=(name,over)=>{for(let i=0;i<=4;i++){d[name]=i;if(!over(i))break}};
  try4('fn',()=>n.scrollWidth>n.clientWidth+1);
  try4('ft',i=>{const r=top.getBoundingClientRect(),c=[...top.children].filter(e=>e.offsetWidth),a=c[0].getBoundingClientRect(),z=c[c.length-1].getBoundingClientRect();return a.left<r.left-1||z.right>r.right+1||(i<3&&document.querySelector('.s').offsetWidth<190)});
  const cur=n.querySelector('[aria-current]');if(cur)cur.scrollIntoView({block:'nearest',inline:'nearest'})}

// ---------- The line to the App ----------
const placeKey=p=>p?[p.view,p.section,...p.crumbs].join('|'):'';
const ON={place(v){const moved=placeKey(v)!==placeKey(place),shape=!place||v.shape!==place.shape;if(moved)leave(v);place=v;if(moved)readSort();if(moved){rows=null;filters=null;cat='';drawFilter();if(onlyFound||query)clearFind();closeTitle()}if(shape)size();if(moved)repool(true);show()},
  titles(v){const first=!rows;rows=v;for(const r of v||[])tidy(r);if(!place)return;if(sheet&&v){const r=v.find(x=>x.k===sheet.it.k);if(r&&r!==sheet.it){sheet.it.m=r.m;acts()}}if(!onlyFound)repool(first&&!!v);show();land()},
  found(v){for(const r of v&&v.rows||[])tidy(r);if(onlyFound){if(v&&v.rows){const m=new Map(v.rows.map(r=>[r.k,r]));for(const r of found.rows)if(m.has(r.k))r.m=m.get(r.k).m}return}found=v;if(query)results()},
  filters(v){const had=cat;filters=v;if(!place)return;drawFilter();if(sheet&&v)for(const f of v.list)for(const r of f.rows||[])if(r.k===sheet.it.k&&r!==sheet.it){sheet.it.m=r.m;acts()}if(had&&!onlyFound)repool(had!==cat);if(had)show();else bars();land()},
  downloads(v){dls=v||[];if(place&&place.view==='downloads')drawDownloads()},anim(v){anim=v;if(place)bars();wake()},covered(v){covered=v;wake()}};
function hear(e){const m=e.data;if(m.t==='cover')return gotCover(m);if(m.t==='facts'){if(sheet&&sheet.it.k===m.k){sheet.facts=m.v;acts()}return}if(m.t==='shown'){shown=m.v;if(shown){size();show()}return}if(m.t==='slow'){noWall=notice=STAGE.slow;show();return}if(ON[m.t])ON[m.t](m.v)}
addEventListener('message',function first(e){if(port||e.source!==parent||!e.ports[0])return;removeEventListener('message',first);port=e.ports[0];port.onmessage=hear;const h=e.data;D=TX[h.lang]||{};ver=h.v||1;newApp=ver>=2;document.documentElement.lang=h.lang||'en';try{const k=JSON.parse(h.keep);if(k.mode==='list')mode='list';light=k.light===true;if(cmp[k.sort])sort0=k.sort;rev0=k.rev===true;if(k.sorts&&typeof k.sorts==='object'&&!Array.isArray(k.sorts))sorts={...k.sorts};stageRestore(k)}catch(_){}
  q.placeholder=T('Search');q.setAttribute('aria-label',T('Search'));$('n').setAttribute('aria-label',T('Sections'));$('sort').setAttribute('aria-label',T('Sort by'));fl.setAttribute('aria-label',T('Filter'));mr.dataset.tip=T('Everything the App can do on this page');turnB.title=T('Reverse the order');turnB.setAttribute('aria-label',turnB.title);bk.title=T('Go back (Alt+Left)');bk.setAttribute('aria-label',bk.title);fw.title=T('Go forward (Alt+Right)');fw.setAttribute('aria-label',fw.title);$('sort').innerHTML=SORTS.map(([k,l])=>`<option value="${k}">${esc(T(l))}</option>`).join('');
  try{if(!stageStart())noWall=STAGE.none}catch(x){console.error('[Look] '+x.message);noWall=STAGE.none}paintMode();size();
  document.fonts.load('800 40px '+fam).catch(()=>{}).then(()=>send('ready'))});
}
