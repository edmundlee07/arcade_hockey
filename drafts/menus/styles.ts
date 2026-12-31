import { block, blockWidth } from './letters';
import { wordmark } from './render/wordmark';
import { logo } from './render/logo';
import { drawText, textWidth, makeCanvas } from './render/text';
import { kitsFor, kitOf, plate, TEAM_IDS } from './data/teams';
import { CUP } from './data/cup';
type G=CanvasRenderingContext2D;
const ITEMS=[['CUP FINAL','ONE GAME FOR THE CUP'],['QUICK MATCH','ANY TEAM, ANY ICE'],['SHOOTOUT','JUST YOU AND HIM'],['PRACTICE','THE ICE TO YOURSELF'],['CONTROLS','CHANGE ANY KEY'],['SOUND: ON','']] as const;
const box=(g:G,c:string,x:number,y:number,w:number,h:number)=>{g.fillStyle=c;g.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h))};
/** A slab with slanted ends, stepped so its edges stay sharp. */
const slab=(g:G,c:string,x:number,y:number,w:number,h:number,lean=.24)=>{g.fillStyle=c;for(let j=0;j<h;j++)g.fillRect(Math.round(x+(h-j)*lean),Math.round(y+j),Math.round(w),1)};
const put=(g:G,i:CanvasImageSource&{width:number;height:number},x:number,y:number,a=0,k=1)=>g.drawImage(i,Math.round(x-i.width*k*a),Math.round(y),i.width*k,i.height*k);
const fade=(g:G,x:number,y:number,w:number,h:number,steps:number,color:string,from:number,to:number,across=true)=>{for(let i=0;i<steps;i++){g.fillStyle=`rgba(${color},${from+(to-from)*(i/(steps-1))})`;if(across)g.fillRect(Math.round(x+w*i/steps),y,Math.round(x+w*(i+1)/steps)-Math.round(x+w*i/steps),h);else g.fillRect(x,Math.round(y+h*i/steps),w,Math.round(y+h*(i+1)/steps)-Math.round(y+h*i/steps))}};
const mark=(g:G,mid:number,y:number,wide:number,dot=1,a=.5)=>{const m=wordmark(Math.max(10,Math.min(44,Math.floor(wide/dot/6.9))));put(g,m,mid,y,a,dot);return m.height*dot};
const fit=(t:string,tall:number,room:number)=>Math.max(7,Math.floor(Math.min(tall,(tall*room)/blockWidth(t,tall))));
const STATS=['speed','shot','hits','goalie'] as const;
const hex=(c:string,k:number)=>'#'+[1,3,5].map(i=>Math.max(0,Math.min(255,Math.round(parseInt(c.slice(i,i+2),16)*k))).toString(16).padStart(2,'0')).join('');
/** A figure drawn bigger, dot for dot. */
const big=(r:any,kit:any,x:number,y:number,fine:number,step:number,k:number)=>{const g=r.g;g.save();g.translate(Math.round(x),Math.round(y));g.scale(k,k);r.figure(kit,0,0,step,fine);g.restore()};

// ---------- 1. TV broadcast
const tv={
 title(r:any){const g:G=r.g,{width:W,height:H,upright:U}=r.layout,NAVY='#0c1430';
  if(U)fade(g,0,H*.25,W,H*.75,10,'8,12,32',0,.92,false);else fade(g,0,0,W*.62,H,12,'8,12,32',.94,0);
  const x=U?16:36,rowh=U?46:42,top=U?H-6*rowh-62:H-6*rowh-52;
  mark(g,x-4,U?H*.09:26,U?W*.9:300,U?1.0:1,0);
  ITEMS.forEach(([t,sub],i)=>{const on=i===0,y=top+i*rowh,h=rowh-7,w=on?(U?W-46:330):U?240:236;
   slab(g,'rgba(4,6,16,.55)',x+3,y+3,w,h);slab(g,on?'#f8f8fc':NAVY,x,y,w,h);slab(g,on?'#e01c34':'#2c4c9c',x,y,on?12:5,h);
   if(!on)slab(g,'#1c2850',x+5,y,w-5,2);
   put(g,block(t,16,on?NAVY:'#ffffff',.24),x+26,y+(h-18)/2);
   if(on&&sub&&!U)drawText(g,sub,x+w-6,y+h/2-3,'#5c6888',{align:1});});
  // ticker
  const fy=H-24;box(g,NAVY,0,fy,W,24);box(g,'#e01c34',0,fy,W,2);slab(g,'#e01c34',-8,fy,U?84:96,24);drawText(g,'TONIGHT',U?12:18,fy+9,'#fff',{});
  const s=['BOS AT TOR','CHI AT DET','MTL AT NYP','CUP FINAL: GAME ONE','PARKING STILL $40'];let tx=U?96:112;for(const t of s){drawText(g,t,tx,fy+9,'#d8e0f4');tx+=textWidth(t)+16;box(g,'#e01c34',tx-9,fy+11,3,3)}
  if(!U){slab(g,NAVY,W-150,26,120,20);box(g,'#e01c34',W-134,33,6,6);drawText(g,'LIVE  8:04 PM',W-122,33,'#fff')}},
 teams(r:any,o:any){const g:G=r.g,{width:W,height:H}=r.layout,k=kitsFor(o.picks,o.wears);const mid=W/2,foot=H-96;
  for(let y=0;y<H;y++){const cut=mid+(H/2-y)*.24;box(g,plate(k[0]),0,y,cut,1);box(g,plate(k[1]),cut,y,W-cut,1)}
  for(const s of[0,1]){const c=s?W*.8:W*.2;g.globalAlpha=.16;const b=logo(k[s]!,120,'');put(g,b,c+(s?20:-20),50,.5,2.4);g.globalAlpha=1}
  fade(g,0,foot-90,W,90,8,'8,12,32',0,.6,false);
  for(const s of[0,1])big(r,k[s],s?W*.79:W*.21,foot+8,4,s?56:8,2);
  g.fillStyle='#fff';for(let y=0;y<H;y++)g.fillRect(Math.round(mid+(H/2-y)*.24)-2,y,4,1);
  slab(g,'#0c1430',mid-124,20,240,26);put(g,block("TONIGHT'S GAME",13,'#ffffff',.24),mid,26,.5);
  // tale of the tape
  STATS.forEach((n,i)=>{const y=122+i*40;slab(g,'#0c1430',mid-124,y,240,30);drawText(g,n.toUpperCase(),mid,y+5,'#8c9cc8',{align:.5});for(const s of[0,1])for(let j=0;j<5;j++)slab(g,j<k[s]![n]?'#f8c030':'#24305c',s?mid+8+j*21:mid-26-j*21,y+16,17,8)});
  for(const s of[0,1]){const w=W*.42,x=s?W-w-24:14,y=foot-4;slab(g,'#0c1430',x,y,w,42);slab(g,k[s]!.trim,s?x+w-8:x,y,8,42);const n=k[s]!.name;drawText(g,`${k[s]!.city}   ${s?'COMPUTER':'YOU'}`,s?x+w-18:x+28,y+6,'#a8b4d8',{align:s?1:0});put(g,block(n,18,'#ffffff',.24),s?x+w-14:x+24,y+17,s?1:0)}
  box(g,'#0c1430',0,H-40,W,40);box(g,'#e01c34',0,H-40,W,2);slab(g,'#f8f8fc',W-226,H-34,196,28);slab(g,'#e01c34',W-226,H-34,10,28);put(g,block('PICK JERSEYS',14,'#0c1430',.24),W-198,H-28);
  put(g,block('LEVEL',12,'#8c9cc8',.24),30,H-27);['EASY','NORMAL','HARD'].forEach((t,i)=>{const x=110+i*92;slab(g,i===1?'#e01c34':'#1c2850',x,H-32,84,22);drawText(g,t,x+44,H-24,'#fff',{align:.5})})}};

// ---------- 2. Jumbotron
const led=(g:G,t:string,x:number,y:number,size:number,on:string,dim:string,cols:number,a=0,rows=9)=>{ // x,y = panel corner; cols wide
 const [c,cg]=makeCanvas(textWidth(t)+2,8);drawText(cg,t,0,0,'#fff');const d=cg.getImageData(0,0,c.width,8).data;const off=Math.round((cols-textWidth(t))*a);
 for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){const px=i-off,py=j-1;const lit=px>=0&&px<c.width&&py>=0&&py<8&&d[(py*c.width+px)*4+3]!>128;g.fillStyle=lit?on:dim;g.fillRect(x+i*size,y+j*size,lit?size:size-1,lit?size:size-1)}};
const frame=(g:G,x:number,y:number,w:number,h:number,b=7)=>{box(g,'#04060c',x-b-1,y-b-1,w+b*2+2,h+b*2+2);box(g,'#3c4454',x-b,y-b,w+b*2,h+b*2);box(g,'#78849c',x-b,y-b,w+b*2,2);box(g,'#1c222e',x-b,y+h+b-2,w+b*2,2);for(let i=x-b+6;i<x+w+b-4;i+=22){box(g,'#1c222e',i,y-b+3,2,2);box(g,'#1c222e',i,y+h+b-5,2,2)}box(g,'#04060c',x-1,y-1,w+2,h+2)};
const jumbo={
 title(r:any){const g:G=r.g,{width:W,height:H,upright:U}=r.layout;g.fillStyle='rgba(4,6,18,.62)';g.fillRect(0,0,W,H);
  // beams from the lamps
  for(const [x,d] of [[W*.08,.5],[W*.92,-.5],[W*.3,.2],[W*.7,-.2]] as const)for(let y=0;y<H;y+=2){g.fillStyle='rgba(190,215,255,.055)';const w=12+y*.3;g.fillRect(Math.round(x+y*d-w/2),y,Math.round(w),2)}
  const S=U?3:3,cols=U?112:128,pw=cols*S,x=Math.round((W-pw)/2),lh=U?W*.36:128;const ty=U?70:22;const y0=ty+lh+22;
  for(const cx of[x+20,x+pw-20])box(g,'#10141e',cx-2,0,4,ty);
  // video screen with the logo
  frame(g,x,ty,pw,lh);const gr=[...Array(10)].map((_,i)=>i);for(const i of gr)box(g,`rgb(${14+i*3},${20+i*5},${60+i*9})`,x,ty+lh*i/10,pw,lh/10+1);
  const m=wordmark(U?38:36);put(g,m,W/2,ty+(lh-m.height)/2,.5);
  g.fillStyle='rgba(0,0,10,.2)';for(let y=0;y<lh;y+=3)g.fillRect(x,ty+y,pw,1);
  // LED rows
  const rows=ITEMS.length,rh=S*9+4;frame(g,x,y0,pw,rows*rh-4);
  ITEMS.forEach(([t],i)=>{const on=i===0;led(g,on?`> ${t} <`:t,x,y0+i*rh,S,on?'#ffffff':'#ff9c18',on?'#a01818':'#241808',cols,.5)});
  // side panels
  if(!U){for(const s of[0,1]){const sx=s?x+pw+30:x-30-126,kit=kitOf(TEAM_IDS[s?5:0]!);frame(g,sx,y0,126,150);led(g,s?'GUEST':'HOME',sx,y0,3,'#ffffff','#14161c',42,.5);led(g,s?'2':'3',sx,y0+34,9,'#ff3820','#280a08',14,.5,9);led(g,s?'SHOTS 21':'SHOTS 24',sx+3,y0+124,2,'#50ff80','#0a1c10',60,.5)}
   for(const s of[0,1])box(g,'#10141e',s?x+pw+8:x-22,y0+40,14,8)}
  drawText(g,'ARROWS TO CHOOSE   ENTER TO PICK',W/2,y0+rows*rh+(U?18:12),'#a8b4d0',{align:.5})},
 teams(r:any,o:any){const g:G=r.g,{width:W,height:H}=r.layout,k=kitsFor(o.picks,o.wears);g.fillStyle='rgba(4,6,18,.72)';g.fillRect(0,0,W,H);
  const S=3,cols=230,pw=cols*S,x=Math.round((W-pw)/2);for(const cx of[x+30,x+pw-30])box(g,'#10141e',cx-2,0,4,30);
  frame(g,x,22,pw,27);led(g,'PICK YOUR TEAM',x,22,S,'#ffa820','#241808',cols,.5);
  const vy=66,vh=236,vw=(pw-16)/2;
  for(const s of[0,1]){const vx=x+s*(vw+16),c=plate(k[s]!);frame(g,vx,vy,vw,vh);for(let i=0;i<8;i++)box(g,hex(c,.45+i*.1),vx,vy+vh*i/8,vw,vh/8+1);g.save();g.beginPath();g.rect(vx,vy,vw,vh);g.clip();
   const b=logo(k[s]!,64,'#ffffff');put(g,b,vx+vw*.29,vy+34,.5,2);big(r,k[s],vx+vw*.74,vy+vh-8,4,s?58:6,1.35);g.fillStyle='rgba(0,0,10,.2)';for(let y=0;y<vh;y+=3)g.fillRect(vx,vy+y,vw,1);g.restore();
   const ny=vy+vh+16;frame(g,vx,ny,vw,72);const lc=Math.floor(vw/S);led(g,k[s]!.name,vx,ny,S,s?'#ffffff':'#ffc840','#1a1610',lc,.5);
   STATS.forEach((n,i)=>{const sx=vx+6+(i%2)*(vw/2),sy=ny+34+Math.floor(i/2)*19;led(g,n.toUpperCase(),sx,sy,2,'#ffa820','#0c0a08',38,0);for(let j=0;j<5;j++)box(g,j<k[s]![n]?'#40e070':'#0e2014',sx+84+j*14,sy+3,11,11)})}
  const by=H-46;frame(g,x,by,pw,27);led(g,'LEVEL < NORMAL >',x,by,S,'#ffa820','#241808',112,.5);led(g,'> PICK JERSEYS <',x+112*S+9,by,S,'#ffffff','#a01818',115,.5)}};

// ---------- 3. 1996 cartridge
const marble=(g:G,W:number,H:number)=>{const T=96;const [c,t]=makeCanvas(T,T);for(let y=0;y<T;y++)for(let x=0;x<T;x++){const v=Math.sin(x*6.283/T*2+Math.sin(y*6.283/T*3)*1.4)+Math.sin(y*6.283/T*2+Math.cos(x*6.283/T)*2)*.8+((x+y)%2?.18:-.18);const n=v>1?3:v>.2?2:v>-.7?1:0;t.fillStyle=['#0c1c58','#12287c','#18349c','#2448b8'][n]!;t.fillRect(x,y,1,1)}
 g.fillStyle=g.createPattern(c,'repeat')!;g.fillRect(0,0,W,H);
 const b=logo(null,40,'');g.globalAlpha=.1;for(let j=0;j*88<H+88;j++)for(let i=0;i*110<W+110;i++)put(g,b,i*110+(j%2?55:0),j*88-10,.5);g.globalAlpha=1};
const steel=(g:G,x:number,y:number,w:number,h:number)=>{const cs=['#04081c','#f0f4ff','#b4c0dc','#7c88ac','#4c5880','#04081c'];cs.forEach((c,i)=>{const d=cs.length-i;box(g,c,x-d,y-d,w+d*2,h+d*2)});box(g,'#2c3454',x-2,y+h+1,w+3,1)};
const cart={
 title(r:any){const g:G=r.g,{width:W,height:H,upright:U}=r.layout;
  const vx=U?20:36,vy=U?186:168,vw=U?W-40:W*.5,vh=U?200:H-168-40;
  const cs=r.stage.canvas??r.canvas3d;const [snap,sg]=makeCanvas(vw,vh);sg.imageSmoothingEnabled=false;const sc=W/ (r.__shot?.width??W);if(r.__shot)sg.drawImage(r.__shot,(W*(U?.0:.22))/sc,(H*(U?.42:.3))/sc,vw/sc*(U?1.1:1.05),vh/sc*(U?1.1:1.05),0,0,vw,vh);
  marble(g,W,H);steel(g,vx,vy,vw,vh);g.drawImage(snap,vx,vy);
  mark(g,W/2,U?26:14,U?W*.92:310,1);
  const lx=U?W/2-92:W*.5+92,ly=U?vy+vh+30:vy+4,st=U?35:42;
  ITEMS.forEach(([t],i)=>{const on=i===0,y=ly+i*st;put(g,block(t,18,on?['#fff890','#f8a010']:['#ffffff','#a8bcec'],0,'#040c34',2),lx,y);
   if(on){const px=lx-30;box(g,'#04081c',px,y+5,20,12);box(g,'#30343c',px+1,y+6,18,10);box(g,'#787e8c',px+3,y+6,14,4)}});
  drawText(g,'© 1996 ISH'.replace('© ',''),W-14,H-16,'#8ca4e4',{align:1});drawText(g,'PRESS START',U?16:vx,H-16,'#ffffff',{shadow:'#040c34'})},
 teams(r:any,o:any){const g:G=r.g,{width:W,height:H}=r.layout,k=kitsFor(o.picks,o.wears);marble(g,W,H);
  put(g,block('PICK YOUR TEAM',20,['#ffffff','#a8bcec'],0,'#040c34',2),W/2,14,.5);
  const w=300,h=250,y=60;for(const s of[0,1]){const x=s?W/2+46:W/2-46-w,c=plate(k[s]!);steel(g,x,y,w,h);box(g,c,x,y,w,h);for(let i=0;i<w+h;i+=26){g.fillStyle=hex(c,.86);for(let j=0;j<h;j++){const a=Math.max(x,x+i-j),e=Math.min(x+w,x+i-j+13);if(e>a)g.fillRect(a,y+j,e-a,1)}}
   box(g,k[s]!.trim,x,y+h-52,w,3);box(g,'#080c20',x,y+h-49,w,49);put(g,logo(k[s]!,64,'#ffffff'),x+w*.28,y+30,.5,2);box(g,'rgba(0,0,0,.25)',x+w*.6,y+h-60,100,8);big(r,k[s],x+w*.77,y+h-56,4,s?58:6,1.15);
   drawText(g,k[s]!.city,x+w/2,y+h-42,'#a8bcec',{align:.5});put(g,block(k[s]!.name,fit(k[s]!.name,20,w-30),['#fff890','#f8a010'],0,'#040c34',1),x+w/2,y+h-30,.5)}
  put(g,block('VS',30,['#ff7060','#c01020'],0,'#ffffff',2),W/2,y+100,.5);
  const ty=H-150;steel(g,W/2-346,ty,692,82);box(g,'#080c20',W/2-346,ty,692,82);STATS.forEach((n,i)=>{const yy=ty+7+i*19;drawText(g,n.toUpperCase(),W/2,yy+2,'#fff890',{size:2,align:.5});for(const s of[0,1])for(let j=0;j<5;j++){const x=s?W/2+66+j*52:W/2-66-48-j*52;box(g,j<k[s]![n]?'#f8a010':'#1c2450',x,yy,48,13);if(j<k[s]![n])box(g,'#fff890',x,yy,48,3)}});
  put(g,block('LEVEL < NORMAL >',14,['#ffffff','#a8bcec'],0,'#040c34',2),W/2-180,H-42,.5);put(g,block('PICK JERSEYS',14,['#fff890','#f8a010'],0,'#040c34',2),W/2+190,H-42,.5);box(g,'#30343c',W/2+76,H-36,16,8);box(g,'#787e8c',W/2+78,H-36,12,3)}};

// ---------- 4. Hockey cards
const CW=196,CH=274;
const card=(r:any,i:number,kit:any,name:string,sub:string,art:(g:G)=>void,foil=false)=>{const [c,g]=makeCanvas(CW,CH);const col=plate(kit);
 box(g,'#fbf8ee',0,0,CW,CH);box(g,'#d8d2c0',0,CH-1,CW,1);box(g,'#d8d2c0',CW-1,0,1,CH);
 box(g,foil?'#c88c10':col,8,8,CW-16,CH-16);if(foil)for(let y=8;y<CH-8;y++)for(let x=8;x<CW-8;x+=1){const v=(x*2+y*3)%90;if(v<26&&(x+y)%2===0)box(g,'#ffe890',x,y,1,1);else if(v<12)box(g,'#fff8d0',x,y,1,1)}
 const old=r.g;r.g=g;g.save();g.beginPath();g.rect(16,16,CW-32,CH-86);g.clip();art(g);g.restore();r.g=old;g.strokeStyle='#10121c';
 box(g,'#10121c',14,14,CW-28,2);box(g,'#10121c',14,CH-72,CW-28,2);box(g,'#10121c',14,14,2,CH-86);box(g,'#10121c',CW-16,14,2,CH-86);
 slab(g,'#10121c',10,CH-66,CW-32,34);slab(g,foil?'#e01c34':kit.trim==='#ffffff'?'#e01c34':'#2448b8',10,CH-66,CW-36,31);const t=fit(name,19,CW-54);put(g,block(name,t,'#ffffff',.24,'#10121c',1),CW/2-2,CH-52-t/2,.5);
 drawText(g,sub,CW/2,CH-24,'#ffffff',{align:.5,shadow:'#10121c'});box(g,'rgba(255,255,255,.35)',8,8,CW-16,1);return c};
const sky=(g:G,a:string,b:string)=>{for(let y=0;y<CH;y+=1){for(let x=0;x<CW;x+=4)box(g,(y/CH+((x/4+y)%2)*.06)>.45?b:a,x,y,4,1)}};
const lay=(g:G,c:HTMLCanvasElement,x:number,y:number,turn:number,k:number,dark=0)=>{g.save();g.translate(Math.round(x),Math.round(y));g.rotate(turn);g.scale(k,k);g.fillStyle='rgba(4,4,12,.45)';g.fillRect(-CW/2+6,-CH/2+8,CW,CH);g.drawImage(c,-CW/2,-CH/2);if(dark){g.fillStyle=`rgba(8,10,24,${dark})`;g.fillRect(-CW/2,-CH/2,CW,CH)}g.restore()};
const felt=(g:G,W:number,H:number)=>{box(g,'#1c3c34',0,0,W,H);for(let y=0;y<H;y+=2)for(let x=(y/2)%2*2;x<W;x+=4)box(g,(x*7+y*13)%11<4?'#24483e':'#18342e',x,y,2,1);fade(g,0,0,W,70,7,'4,12,12',.5,0,false)};
const cards={
 title(r:any){const g:G=r.g,{width:W,height:H,upright:U}=r.layout,k=TEAM_IDS.map((t:any)=>kitOf(t));felt(g,W,H);
  const five=[card(r,0,k[0],'CUP FINAL','ONE GAME FOR THE CUP',c=>{sky(c,'#f8d868','#d87820');for(let a=0;a<14;a++){c.save();c.translate(98,100);c.rotate(a*Math.PI/7);c.fillStyle='rgba(255,248,200,.45)';c.fillRect(0,-7,170,14);c.restore()}put(c,logo('CUP',70,'#5c2c08'),98,28,.5,2)},true),
   card(r,1,k[1],'QUICK MATCH','ANY TEAM, ANY ICE',c=>{sky(c,'#4c70c8','#b8d0f4');big(r,k[1],64,246,4,8,1.4);big(r,k[5],138,246,4,56,1.4)}),
   card(r,2,k[3],'SHOOTOUT','JUST YOU AND HIM',c=>{sky(c,'#7c1424','#d83848');put(c,logo(k[3]!,64,''),98,20,.5,2.2);big(r,k[3],98,290,4,0,1.7)}),
   card(r,3,k[4],'PRACTICE','THE ICE TO YOURSELF',c=>{sky(c,'#2c8c84','#a8e0d8');big(r,k[4],98,290,4,30,1.7)}),
   card(r,4,k[2],'CONTROLS','CHANGE ANY KEY',c=>{sky(c,'#383c4c','#6c7488');put(c,logo(k[2]!,64,''),98,46,.5,2)})];
  if(U){mark(g,W/2,34,W*.88);const cy=H*.52;lay(g,five[4]!,W/2-150,cy+26,-.2,.8,.45);lay(g,five[1]!,W/2+150,cy+26,.2,.8,.45);lay(g,five[0]!,W/2,cy,-.02,1.25);for(let i=0;i<5;i++)box(g,i===0?'#f8c030':'#587c70',W/2-46+i*20,H-128,12,5);const t='SWIPE FOR MORE';drawText(g,t,W/2,H-108,'#d8f0e4',{align:.5});slab(g,'#10121c',W/2-76,H-84,146,40);slab(g,'#e01c34',W/2-76,H-84,143,37);put(g,block('PLAY',18,'#ffffff',.24),W/2,H-75,.5);return}
  mark(g,W/2,8,270);const cy=H*.62;for(const [i,x,y,t] of [[3,-330,34,-.2],[4,330,34,.2],[2,-186,10,-.1],[1,186,10,.1]] as const)lay(g,five[i]!,W/2+x,cy+y,t,.86,.28);lay(g,five[0]!,W/2,cy+2,-.015,1.1);
  drawText(g,'ARROWS FLIP THROUGH   ENTER TO PICK      M SOUND',W/2,H-14,'#d8f0e4',{align:.5,shadow:'#0c1c18'})},
 teams(r:any,o:any){const g:G=r.g,{width:W,height:H}=r.layout,k=kitsFor(o.picks,o.wears);felt(g,W,H);put(g,block('PICK YOUR TEAM',18,'#ffffff',.24,'#10121c',2),W/2,12,.5);
  for(const s of[0,1]){const kit=k[s]!,c=card(r,s,kit,kit.name,kit.city,q=>{sky(q,hex(plate(kit),.7),hex(plate(kit),1.25));g;put(q,logo(kit,64,'#ffffff'),54,24,.5,1);big(r,kit,112,292,4,s?58:6,1.7)});
   const x=W/2+(s?170:-170);lay(g,c,x,H*.44,s?.035:-.035,1.18);
   // back of the card, peeking out
   const bx=s?W-126:22;box(g,'rgba(4,4,12,.4)',bx+4,120,104,168);box(g,'#e8dcc0',bx,114,104,168);box(g,hex(plate(kit),1),bx+5,119,94,16);drawText(g,s?'COMPUTER':'YOU',bx+52,123,'#fff',{align:.5});STATS.forEach((n,i)=>{const y=146+i*32;drawText(g,n.toUpperCase(),bx+9,y,'#5c4c30');for(let j=0;j<5;j++)box(g,j<kit[n]?'#c01c30':'#ccbf9c',bx+9+j*17,y+11,14,8)})}
  put(g,block('VS',26,'#f8c030',.24,'#10121c',2),W/2,H*.4,.5);
  slab(g,'#10121c',W/2-250,H-46,220,34);slab(g,'#2c5c50',W/2-250,H-46,217,31);put(g,block('LEVEL < NORMAL >',13,'#ffffff',.24),W/2-141,H-37,.5);slab(g,'#10121c',W/2+22,H-46,220,34);slab(g,'#e01c34',W/2+22,H-46,217,31);put(g,block('PICK JERSEYS',14,'#ffffff',.24),W/2+132,H-38,.5)}};

// ---------- 5. Big type
const type={
 title(r:any){const g:G=r.g,{width:W,height:H,upright:U}=r.layout;fade(g,0,H*.4,W,H*.6,9,'6,8,20',0,.8,false);fade(g,0,0,W,110,7,'6,8,20',.7,0,false);
  mark(g,U?W/2:26,U?34:18,U?W*.8:230,1,U?.5:0);
  const x=U?20:34,names=ITEMS.slice(1);let y=U?H-262:H-222;const t=U?fit('CUP FINAL',62,W-46):72;
  put(g,block('CUP FINAL',t,['#ffffff','#ffffff'],.18,'#0a0c18',3),x,y-t-(U?14:4));box(g,'#e01c34',x+2,y+(U?-4:14),U?W-44:blockWidth('CUP FINAL',t)+16,5);
  if(U)names.forEach(([n],i)=>put(g,block(n,20,'#c8d4ec',.18,'#0a0c18',1),x,y+16+i*42));
  else{drawText(g,'ONE GAME FOR THE CUP',x+4,y+28,'#ffffff',{size:2,shadow:'#0a0c18'});let nx=x;names.forEach(([n])=>{const b=block(n,17,'#c8d4ec',.18,'#0a0c18',1);put(g,b,nx,H-72);nx+=b.width+26});drawText(g,'< > TO CHOOSE   ENTER TO PLAY',x+4,H-28,'#98a8cc')}},
 teams(r:any,o:any){const g:G=r.g,{width:W,height:H}=r.layout,k=kitsFor(o.picks,o.wears);
  for(const s of[0,1]){const x=s?W/2:0,kit=k[s]!,c=plate(kit);box(g,c,x,0,W/2,H);g.save();g.beginPath();g.rect(x,0,W/2,H);g.clip();const n=kit.name,t=fit(n,64,W/2-40);const cx=x+W/4;
   g.globalAlpha=.9;const b=logo(kit,72,'#ffffff');put(g,b,x+(s?W/2-84:84),56,.5,1.5);g.globalAlpha=1;big(r,kit,cx+(s?-24:24),H-126,4,s?58:6,1.95);
   put(g,block(n,t,'#ffffff',.18,'#0a0c18',3),cx,H-166,.5);drawText(g,s?'COMPUTER':'YOU',x+(s?W/2-24:24),24,'#ffffff',{size:2,align:s?1:0,shadow:'#0a0c18'});
   STATS.forEach((q,i)=>{const sx=x+34+i*98;drawText(g,q.toUpperCase(),sx,H-92,'#ffffff',{shadow:hex(c,.5)});for(let j=0;j<5;j++)box(g,j<kit[q]?'#ffffff':hex(c,.6),sx+j*13,H-78,10,10)});g.restore();
   for(const d of[0,1])put(g,block(d?'>':'<',22,'#ffffff',0,'#0a0c18',1),x+(d?W/2-34:14),H*.42)}
  box(g,'#0a0c18',0,H-48,W,48);put(g,block('NORMAL',18,'#98a8cc',.18),34,H-34);drawText(g,'UP AND DOWN FOR LEVEL',150,H-28,'#5c6884');const b=block('PICK JERSEYS',18,'#ffffff',.18);put(g,b,W-34,H-34,1);box(g,'#e01c34',W-34-b.width,H-11,b.width,4)}};
export const MOCKS=[tv,jumbo,cart,cards,type];
