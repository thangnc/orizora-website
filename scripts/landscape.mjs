// Seeded paper cuts for the four depths of each landscape. Draw offline only.
export function printLandscape(scene, tall) {
  let seed=12345+scene*21;
  const rand=()=> (seed=seed*16807%2147483647)/2147483647;
  const r=(a,b)=>a+(b-a)*rand();
  const pick=palette=>palette[Math.floor(rand()*palette.length)];
  const w=tall?555:1600, horizon=tall?778:718;
  const night=scene===2, autumn=scene===1, spring=scene===3;
  const layers=[];
  let c;
  function layer(){
    const canvas=document.createElement('canvas');
    const scale=tall?1024/1100:1.2;
    canvas.width=Math.round((w+100)*scale);
    canvas.height=Math.round(1100*scale);
    c=canvas.getContext('2d');
    c.scale(scale,scale);
    c.translate(50,50);
    layers.push(canvas);
  }
  function path(points){
    c.beginPath();
    for(let i=0;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);
  }
  function poly(fill,...p){path(p);c.fillStyle=fill;c.fill()}
  function line(color,width,...p){path(p);c.lineWidth=width;c.strokeStyle=color;c.stroke()}
  function rect(color,x,y,a,b){c.fillStyle=color;c.fillRect(x,y,a,b)}
  function oval(color,x,y,a,b=a){
    c.beginPath();c.ellipse(x,y,a,b,0,0,Math.PI*2);c.fillStyle=color;c.fill();
  }
  function gradient(start,end,...colors){
    const g=c.createLinearGradient(0,start,0,end);
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
    return g;
  }
  function ridge(color,profile,noise,trees=false){
    const vertices=[];
    function span(x,y,u,v,j){
      if(u-x<6){ vertices.push(x,y); return }
      const mid=(y+v)/2+r(-j,j);
      span(x,y,(x+u)/2,mid,j*.56);
      span((x+u)/2,mid,u,v,j*.56);
    }
    for(let i=0;i<profile.length-2;i+=2)span(...profile.slice(i,i+4),noise);
    for(let i=0;trees && i<vertices.length;i+=2){
      const [x,y]=vertices.slice(i,i+2);
      poly(color,x-5,y+5,x,y-r(2,20),x+5,y+6);
    }
    poly(color,...vertices,w+60,horizon+1,-60,horizon+1);
  }
  function pine(x,y,size,ink,lit=ink) {
    c.save();c.translate(x,y);c.scale(size,size);
    const bend=r(-10,10);
    poly(ink,-4,3,bend*.6,-66,bend,-122,1,-79,3,0);
    for(let j=0;j<14;j++){
      const v=-110+j*7, u=bend*(-v/115);
      const radius=r(.55,1.15)*(10+j*2.35);
      const tip=u+radius*(j%2===0?-1:1);
      poly(ink,u-2,v+10,tip,v-3,u+2,v+5);
      for(let k=0;k<14;k++){
        const a=tip+r(-.5,.5)*radius, b=v+r(-8,1)+Math.abs(a-tip)*.3;
        poly(ink,a-6,b+4,a,b-r(3,14),a+6,b+4);
        if(k%3===0)poly(lit,a-6,b,a,b-10,a+2,b-2);
      }
    }
    c.restore();
  }
  // Sweeping black pine and clusters of needles.
  function bough(x,y,scale,ink,light) {
    c.save();c.translate(x,y);c.scale(scale,Math.abs(scale));
    poly(ink,-65,22,58,-19,140,-25,238,-81,343,-122,245,-70,152,-10,79,-4,-24,58);
    for(const [u,v,radius] of [[38,-72,86],[105,-42,66],[165,-99,72],[216,-55,74],[285,-118,86],[345,-126,42],[268,-42,32],[93,22,43]]){
      poly(ink,u-62,v+56,u-15,v+18,u,v-24,u-6,v+20);
      for(let i=0;i<37;i++){
        const a=r(-radius,radius), b=r(-radius*.44,0)+a*a/(radius*3);
        const bx=u+a,by=v+b;
        line(ink,1.4,bx,by,u-12,v+21);
        oval(ink,bx,by,r(7,18),r(6,12));
        for(let k=0;k<14;k++){
          const theta=r(0,Math.PI), h=r(9,20);
          poly(i%7===0?light:ink,bx-3,by,bx+h*Math.cos(theta),by-h*Math.sin(theta),bx+4,by+1);
        }
      }
    }
    c.restore();
  }
  function maple(x,y,size,canopy=false){
    c.save();c.translate(x,y);c.scale(size,size);
    if(!canopy)poly('#51272a',-5,5,-3,-55,-27,-83,-1,-64,17,-96,2,-49,5,5);
    for(let i=0;i<34;i++){
      const xx=r(-52,52), yy=r(-100,-60)+xx*xx/130;
      if(!canopy)line('#51272a',1,xx,yy,0,-32);
      for(let k=0;k<19;k++){
        const u=xx+r(-13,13),v=yy+r(-12,12);
        poly(pick(['#762d24','#ad3921','#c34822','#dc6a28','#e69639']),u-8,v,u,v-6,u+8,v+3,u-3,v+5);
      }
    }
    c.restore();
  }
  function tower(x,y,scale,levels){
    c.save();c.translate(x,y);c.scale(scale,scale);
    const ink='#213b41';
    const red='#93422b';
    rect(ink,-60,-12,120,13);
    for(let j=0;j<levels;j++){
      c.save();c.translate(0,-j*56);c.scale(1-j*.085,1);
      rect(red,-45,-56,90,47);
      rect('#f3cc97',-40,-46,78,30);
      rect('#301d2190',13,-46,25,30);
      for(let i=-40;i<=40;i+=10)rect(ink,i-1.6,-52,3.2,36);
      for(let i=-47;i<=47;i+=47)rect(red,i-3,-56,6,54);
      rect(ink,-61,-13,122,9);
      rect(red,-60,-22,120,3);
      for(let i=-58;i<=58;i+=7)rect(red,i,-22,2,12);
      poly(ink,-86,-60,-65,-56,64,-56,86,-60,50,-40,-54,-40);
      poly('#34545a',-90,-68,-75,-61,-37,-69,-8,-87,9,-87,39,-69,76,-61,90,-68,68,-52,10,-49,-62,-52);
      poly(ink,9,-86,39,-69,76,-61,90,-68,68,-52,10,-49);
      for(let i=-57;i<70;i+=5)line('#f6c47b60',1,i*.25,-77,i,-54);
      line(ink,4,-89,-66,-63,-54,10,-52,68,-55,89,-66);
      line('#d5ad72',1.7,-89,-68,-63,-57,10,-55,67,-58,89,-68);
      for(const i of [-80,79]){line(ink,1,i,-59,i,-48);oval(red,i,-48,2,3)}
      c.restore();
    }
    const top=-(levels-1)*56-85;
    line(ink,3,0,top,0,top-64);
    for(let i=0;i<8;i++)oval(ink,0,top-9-i*4,9-i*.66,1.5);
    oval('#bd7535',0,top-53,3,6);
    c.restore();
  }
  function boat(x,y,scale,ink){
    c.save();c.translate(x,y);c.scale(scale,scale);
    poly(ink,-44,-8,0,-4,45,-10,25,1,-24,1);
    line(ink,1.4,-7,-5,-7,-76);
    poly('#fff4d4',-6,-73,20,-63,32,-15,-3,-10);
    poly('#e8b779',20,-63,29,-55,32,-15);
    for(let i=0;i<5;i++)line('#9566428c',.9,-6,-19-i*10,30-i*2.5,-22-i*9);
    oval(ink,-24,-20,2.4);
    poly(ink,-30,-7,-25,-18,-21,-18,-19,-7);
    for(let i=0;i<9;i++)rect(ink+'68',r(-35,6),5+i*3,r(10,49),1.8);
    c.restore();
  }

  function merchantShip(x,y,size){
    c.save(); c.translate(x,y); c.scale(size,size);
    const ink='#111b31', spar='#593a34', gold='#efa653';
    // Three masts and the stays between their tops and the bowsprit.
    line(ink,4,-216,-98,-129,-48);
    line(ink,1,-215,-98,-82,-284,22,-331,110,-226,163,-94);
    line(ink,1,-162,-60,-82,-251,22,-298,143,-69);
    for(const [u,top,s] of [[110,-226,.57],[22,-331,1],[-82,-284,.78]]){
      line(ink,4,u,-33,u,top);
      for(let j=-2;j<=2;j++)line(ink,.9,u+j*13,-48,u,top+58);
      for(let j=0;j<13;j++)line(ink,.9,u-j*2.1,top+55+j*11,u+j*2.1,top+55+j*11);
      for(const [v,half,h] of [[33,39,48],[85,59,64],[156,75,81]]){
        const a=u-half*s,b=u+half*s,t=top+v*s,d=t+h*s;
        const cream=gradient(t,d,'#e6b999','#ffe7b3','#b97e68');
        line(spar,4,a-7,t+1,b+7,t-4);
        poly(cream,a,t+3,b,t-2,b-12,d-12,u-25*s,d,a-17*s,d+2,a-23*s,t+26*s);
        poly('#fff5cb9c',a,t+3,u,t+1,a-17*s,d+2,a-23*s,t+26*s);
        poly('#ab636268',b,t-2,b-12,d-12,a-17*s,d+2,b-32*s,d-24*s);
        for(let i=1;i<7;i++){
          const X=a+(b-a)*i/7;
          line('#6334414a',.95,X,t+2,X-16*s,d-i*1.9);
        }
      }
      poly(ink,u-10,top+28,u+10,top+28,u+6,top+34,u-7,top+34);
    }
    poly('#f4d098',-195,-93,-97,-231,-155,-89);
    poly('#f9deb3',-161,-83,-89,-211,-103,-72);
    for(const [i,color] of ['#dc4930','#fdf2d6','#1e426d'].entries()){
      const t=-331+i*10;
      poly(color,22,t,55,t+6,95,t+1,88,t+12,55,t+16,22,t+10);
    }
    poly(ink,-179,-67,-78,-48,42,-46,88,-69,139,-88,157,-62,143,-17,77,0,-94,0,-147,-22);
    for(let j=0;j<3;j++){
      const v=-51+j*9;
      line('#c18151',2,-154,v,-65,v+14,55,v+14,150,v-6);
    }
    rect(ink,89,-92,63,31);
    for(let i=0;i<7;i++)rect(gold,96+i*8,-85,5,11);
    for(let i=0;i<16;i++)rect(gold,-125+16*i,-30+Math.sin(i*.21)*9,6,4);
    for(let i=0;i<38;i++){
      const u=r(-146,138);
      rect(i%4?'#101e36a6':'#ffbc6eaa',u,r(2,56),r(10,43),r(1,3));
    }
    c.restore();
  }
  function sea(){
    const h=tall?744:700;
    rect(gradient(h,1024,'#ecae80','#485d7b','#102f49','#0c1a32'),-60,h,w+120,370);
    for(let i=0;i<1550;i++){
      const x=r(-60,w+60),y=h+rand()**1.4*324, length=r(8,65);
      const color=Math.abs(x-sx)<r(15,105)?'#ffdb8fc2':pick(['#fff9ed50','#22345255','#b1cae942']);
      poly(color,x,y,x+length*.42,y-r(1,3),x+length,y,x+length*.33,y+1);
    }
    // Stepped gables silhouette the distant harbour.
    for(let i=0;i<58;i++){
      const u=r(-30,w*.37),v=h-r(9,42);
      rect('#30364a',u,v,20,h-v);
      for(let j=0;j<4;j++)rect('#30364a',u+j*2,v-4*j,20-j*4,5);
      for(let j=0;j<3;j++)rect('#fdb567',u+4+j*5,v+5,2,5);
    }
    const u=w*.16,v=h-66;
    poly('#182641',u-25,h,u-12,v,u,v-19,u+13,v,u+24,h);
    for(let i=0;i<4;i++){
      c.save();c.translate(u,v);c.rotate(.59+i*Math.PI/2);
      line('#1a253c',3,0,0,0,-58);
      poly('#322b3d',0,-10,-9,-16,-12,-58,0,-58);c.restore();
    }
    layer();
    merchantShip(w*.41,h+14,.21);
    merchantShip(w*(tall?.577:.736),tall?831:800,tall?.66:1.29);
    layer();
    for(let j=0;j<6;j++){
      const y=858+32*j;
      const tone=pick(['#122943','#18314b','#13243d','#101f35']);
      for(let x=-110;x<w+80;x+=65){
        const peak=y-r(6,48);
        poly(tone,x-67,y+20,x+42,peak,x+81,y+5,x+134,y+57,x-72,y+56);
        poly('#ACC8CF45',x-30,y+7,x+42,peak,x+57,peak+12,x+33,peak+6);
      }
    }
  }
  function shrineGate(x,y,size){
    c.save();c.translate(x,y);c.scale(size,size);
    const red='#ba3724', dark='#5b2630', black='#302433';
    for(const side of [-1,1]){
      c.save();c.scale(side,1);
      poly(red,69,-205,94,-205,106,0,73,0);
      poly(dark,85,-205,94,-205,106,0,92,0);
      rect(black,71,-38,37,38);
      rect(dark,68,-42,42,6);
      rect(red,33,-67,115,8);
      for(const u of [39,124]){
        rect(red,u,-92,15,96);rect(black,u,-28,15,32);rect(black,u-2,-96,19,6);
      }
      c.restore();
    }
    rect(red,-129,-171,258,16);
    rect(dark,-129,-159,258,6);
    rect(red,-10,-210,20,42);
    poly(red,-151,-221,0,-210,151,-221,135,-196,0,-188,-135,-196);
    poly(black,-172,-243,-141,-230,0,-221,141,-230,172,-243,156,-215,0,-202,-156,-215);
    line('#ffbd70',3,-160,-224,0,-211,160,-224);
    rect('#f9c371',-15,-191,30,37);rect(black,-12,-188,24,31);
    for(let i=0;i<48;i++){
      const u=r(50,122)*(i%2?1:-1);
      rect('#94252480',u,r(6,75),r(9,45),2);
    }
    c.restore();
  }
  function cherry(x,y,s){
    c.save();c.translate(x,y);c.scale(s,Math.abs(s));
    poly('#502e3c',-90,98,104,8,213,-24,337,-103,241,-29,324,-5,206,-7,93,32,-56,126);
    for(let i=0;i<55;i++){
      const u=r(0,335), v=-u*.24+r(-53,43);
      line('#552938',2,u,v,u-68,25-u*.23);
      for(let j=0;j<49;j++){
        const a=u+r(-45,46), b=v+r(-28,31);
        const pigment=pick(['#c95f77','#e88997','#fac6bf','#ffdbcc','#fff0df']);
        poly(pigment,a-6,b,a,b-9,a+9,b-2,a+3,b+5);
      }
    }
    c.restore();
  }
  function pavilion(x,y,size){
    c.save();c.translate(x,y);c.scale(size,size);
    const ink='#222732', jade='#256061', red='#903126', stone='#e1bd83';
    for(let j=0;j<2;j++)rect(stone,-150+j*5,-12-j*11,300-j*10,11);
    for(let i=-3;i<=3;i++){
      rect(red,i*41-6,-138,12,117);
      rect('#4c2627',i*41,-132,6,110);
      rect(jade,i*41-12,-137,24,20);
      rect(stone,i*41-8,-39,16,17);
    }
    rect(ink,-152,-116,304,16);
    rect(jade,-150,-125,300,15);
    rect(red,-137,-61,274,6);
    for(let i=-132;i<=132;i+=9)rect(red,i,-56,3,32);
    for(let i=-152;i<152;i+=9)rect('#ffcd77',i,-119,4,6);
    poly(ink,-202,-144,-144,-138,-93,-151,-60,-192,60,-192,93,-151,144,-138,202,-144,146,-113,-146,-113);
    poly('#46464a',-196,-145,-143,-140,-95,-153,-64,-192,60,-192,112,-149,194,-144,152,-128,0,-124,-141,-128);
    for(let i=-150;i<=150;i+=9)line('#cfad8099',1.7,i*.41,-188,i,-125-i*i*.0002);
    line(ink,6,-80,-202,-63,-192,60,-192,80,-202);
    for(let i=-5;i<=5;i++)oval(ink,i*12,-194,3,4);
    line('#edb668',3,-201,-146,-152,-127,0,-119,152,-127,201,-146);
    rect('#292634',-27,-117,54,21);
    c.restore();
  }

  layer();
  const sky=spring?['#f6e3de','#ffefe1','#e5908d']:night?['#14233f','#2a4563','#b97d74']:autumn?['#f4dbb7','#fff2d6','#ffba75']:['#f0e6d2','#fff7e6','#f5cdaa'];
  rect(gradient(-50,horizon,...sky),-50,-50,w+100,1100);
  const sx=tall?w*.72:w*.764,sy=tall?538:331,sr=tall?83:133;
  const glow=c.createRadialGradient(sx,sy,sr*.4,sx,sy,sr*3.6);
  glow.addColorStop(0,night?'#ffdeb54a':'#ffa65149');glow.addColorStop(1,'#ffb17800');
  rect(glow,-50,-50,w+100,1100);
  oval(gradient(sy-sr,sy+sr,...(night?['#fff2cd','#f7d69c']:['#f69c60','#ffcf83'])),sx,sy,sr);
  layer();
  if(night)for(let i=0;i<196;i++)oval('#ffebc899',rand()*w,rand()*580,rand()*1.4);
  for(let i=0;i<56;i++){
    const x=r(-70,w+80), y=r(tall?416:138,horizon), length=r(30,207);
    poly(night?'#fdbca31a':'#fffbea66',x-length,y,x-length*.3,y-r(1,8),x+length,y-1,x+length*.31,y+2);
  }
  if(night){sea();return layers}
  // A distant folded mountain with broken seams of snow.
  const mx=tall?w*.32:w*(spring?.462:.575), my=tall?648:522;
  if(autumn){
    ridge('#d49260',[-60,horizon-63,w*.31,horizon-77,w*.48,my+73,w*.63,my-5,w*.69,my+30,w*.78,my-84,w*.92,my-39,w+60,my-111],47);
    ridge('#9f5948',[-60,horizon-109,w*.39,horizon-45,w*.48,my+111,w*.58,my+61,w*.71,my+97,w*.87,my-53,w+60,my-30],34,true);
  } else {
    c.save();c.translate(mx,my); c.scale(tall?.68:1,tall?.8:1);
    const face='#8aabb1';
    const shade='#678995';
    const snow='#fff3dd';
    poly(face,-460,198,-194,109,-90,49,-25,-4,13,-6,39,14,89,51,213,101,432,178,455,249,-456,260);
    poly(shade,13,-6,39,14,89,51,213,101,432,178,455,249,-26,229,10,53,-82,114);
    poly(face,28,23,58,48,190,123,44,67);
    poly(shade,-31,12,-167,100,-58,48,-120,114);
    poly(snow,-149,83,-96,50,-27,-5,-13,-2,11,-7,25,1,42,16,82,47,109,59,53,45,26,24,52,60,12,34,-2,14,-39,70,-28,34,-77,65,-56,38,-96,63,-89,51);
    for(let i=0;i<48;i++){
      const x=r(-44,40),y=r(16,36);
      poly(snow,x,y,x+r(1.1,2.5)*x,r(33,82),x+r(1,7),y);
    }
    c.restore();
  }
  const mist=autumn?'#f8c184':'#ffedd2';
  rect(gradient(my+19,horizon,mist+'00',mist+'ee'),-50,my,w+100,290);
  ridge(autumn?'#bb7045':'#8ea9a6',[-60,tall?645:602,w*.13,horizon-65,w*.33,horizon-28,w*.54,horizon-60,w*.64,horizon-32,w*.82,my+20,w+64,my-54],32);
  rect(gradient(horizon-112,horizon,mist+'00',mist+'ee'),-50,horizon-112,w+100,112);
  for(let i=0;i<52;i++){
    const x=r(-150,w+150),y=horizon-r(16,105);
    poly(mist+'80',x-150,y,x,y-r(1,10),x+r(17,211),y);
  }
  const water=autumn?['#ffdf9d','#c68356','#463637']:['#ffe4b2','#83acb0','#234855'];
  rect(gradient(horizon,970,...water),-50,horizon,w+100,380);
  for(let i=0;i<1850;i++){
    const x=r(-50,w+50), y=horizon+rand()**1.45*300;
    const color=Math.abs(sx-x)<r(0,130)?'#ffefb3b0':pick([mist+'85','#1839542f','#ffffff58']);
    const len=r(2,36);
    poly(color,x,y,x+len,y-1,x+len*1.7,y,x+len*.6,y+r(.3,1.5));
  }
  const hills=autumn?'#90513a':'#547c80';
  ridge(hills,[-60,horizon-151,w*.17,horizon-60,w*.35,horizon-26,w*.43,horizon-53,w*.6,horizon+4,w*.75,horizon-56,w*.9,horizon-102,w+70,horizon-141],18,true);
  rect(gradient(horizon-70,horizon,mist+'00',mist+'75'),-50,horizon-70,w+100,70);
  const distant=autumn?'#713836':'#365c65';
  for(let i=0;i<90;i++){
    const x=r(-10,w*.48), h=r(5,16);
    rect(distant,x,horizon-h,14,h);
    poly(distant,x-5,horizon-h,x+9,horizon-h-7,x+20,horizon-h);
  }
  for(let j=0;j<25;j++)pine(r(-20,w*.42),horizon,r(.12,.45),distant);
  for(let j=0;j<7;j++){
    const x=(tall?.16:.5)*w+r(-.09,.09)*w;
    const y=(tall?508:228)+r(-40,34), s=r(.4,.96);
    poly('#425657',x-12*s,y-5*s,x-4*s,y-4*s,x,y,x+4*s,y-2*s,x+12*s,y-s,x+5*s,y,x,y+3*s,x-5*s,y-2*s);
  }

  layer();
  const deep=autumn?'#492d32':'#1c4148';
  const dark=autumn?'#2d2429':'#102b33';
  const accent=autumn?'#b44124':'#346361';
  if(!spring && !autumn){
    boat(w*.536,horizon+64,tall?.55:.94,deep);
    boat(w*.658,horizon+33,.41,deep);
  }
  const bankTop=tall?716:594;
  if(!autumn && !spring)tower(w*.87,bankTop+17,tall?.53:.89,3);
  for(let i=0;i<40;i++){
    const x=r(.697,1.07);
    const y=bankTop+Math.max(0,.85-x)*840;
    pine(x*w,y,r(.2,.86)*(tall?.65:1),deep,accent);
  }
  poly(deep,w*.61,horizon+55,w*.68,horizon+17,w*.75,bankTop+66,w*.82,bankTop+5,w*.91,bankTop-9,w+60,bankTop-40,w+60,990,w*.8,horizon+86);
  for(let j=0;j<42;j++){
    const x=r(.72,1.05),y=bankTop+Math.max(0,.84-x)*680+r(32,83);
    pine(w*x,y,r(.25,.72)*(tall?.65:1),dark,deep);
  }
  if(autumn){
    for(let i=0;i<17;i++)maple(r(w*.87,w*1.1),r(620,756),r(.4,1.25));
    const px=w*(tall?.69:.757), py=bankTop+30;
    const scale=tall?.52:1;
    const base=px-163*scale;
    const end=horizon+100;
    poly('#573732',base,py-3,px+155*scale,py-3,w,py+90,w*.61,end,w*.54,end-4);
    // Stagger the retaining stones along the sloping bank above the bridge.
    for(let j=0;j<9;j++){
      const t=j/9, x=base*(1-t)+w*.56*t;
      const v=py+(end-py-6)*t;
      const block=37*scale;
      for(let k=0;k<9;k++){
        const u=x+(k-j%2*.5)*block;
        rect(pick(['#704034','#643932','#84493a','#8a5841']),u,v,block-1,(end-py-6)/9-1);
      }
    }
    for(let i=0;i<9;i++)maple(r(px+86*scale,w),r(py+59,end),scale*r(.6,1.22));
    pavilion(px,py,scale);
    c.save();c.translate(w*.47,horizon+78);c.scale(tall?.51:1.26,tall?.58:1);
    for(let i=-2;i<=2;i++)rect('#664338',i*86-8,-57+i*i*9,16,96-i*i*8);
    for(let i=-10;i<=10;i++)rect('#9b7052',i*24-3,-82+i*i*.6,6,35);
    for(const [dy,color,size] of [[2,'#543933',20],[-8,'#d6a26e',10],[-27,'#805b48',6]]){
      c.beginPath();c.moveTo(-246,dy);c.quadraticCurveTo(0,dy-111,246,dy);
      c.lineWidth=size;c.strokeStyle=color;c.stroke();
    }
    c.restore();
    for(let i=0;i<10;i++)pine(r(w*.65,w*.78),end+r(-4,14),r(.37,.76)*scale,deep,accent);
  }
  const leftBank=tall?800:781;
  poly(deep,-60,leftBank-90,w*.205,leftBank-8,w*.34,leftBank+54,w*.44,leftBank+74,-60,leftBank+100);
  for(let i=0;i<35;i++){
    const x=r(-.04,.349);
    pine(w*x,leftBank-54+230*x,r(.24,.94)*(tall?.7:1),deep,accent);
  }

  if(spring)shrineGate(w*(tall?.56:.656),horizon+78,tall?.67:1.17);
  layer();
  const foreground=autumn?'#28252b':'#0d2730';
  const base=tall?909:896;
  poly(foreground,-60,base-150,w*.16,base-70,w*.25,base-78,w*.365,base-7,w*.59,base+6,w*.72,base-34,w*.84,base-53,w+60,base-166,w+60,1060,-60,1060);
  for(let i=0;i<43;i++){
    const x=r(-.05,1.09), y=base+28-265*(x-.5)**2;
    if(autumn && (x<.33||x>.83)) maple(w*x,y,r(.6,1.38));
    else pine(w*x,y,.15+rand()*.56+2.9*(x-.5)**2,foreground,dark);
  }
  bough(-24,tall?820:770,tall?.42:.92,foreground,deep);
  bough(w+24,tall?886:850,tall?-.43:-.89,foreground,deep);
  if(spring){
    cherry(w+21,tall?500:274,tall?-.44:-.64);
    cherry(-29,tall?746:791,tall?.45:.94);
    for(let j=0;j<37;j++){
      const x=r(w*.47,w),y=r(tall?510:336,770);
      poly('#f89193ad',x-6,y,x,y-4,x+7,y-6,x+2,y+1);
    }
  } else if(autumn) {
    const branch=tall?520:306;
    poly('#51272a',w+60,branch+38,w-43,branch-38,w-157,branch-69,w-71,branch-43,w+60,branch+81);
    for(let i=0;i<17;i++)maple(w-r(-10,tall?35:165),r(-29,57)+branch,r(.7,1.45)*(tall?.65:1),true);
  } else {
    bough(w+32,tall?447:264,tall?-.32:-.86,deep,dark);
    bough(w+54,tall?503:410,tall?-.24:-.56,deep,dark);
  }
  return layers;
}
