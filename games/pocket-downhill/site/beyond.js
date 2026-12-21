// Roadside architecture on the five Beyond runs. The moving outer margins
// trace the branches, including a split running under a single arch.
const {PI,cos,sin,abs,max,min,floor}=Math, tau=PI*2;
const sides=[-1,1], ivory=0xffefd1, iron=0x243443;
export function beyond(course,from,to,tools){
  const {point,place,v,rand,range,pick,box,beam,taper,tuft,palm,solid,glow,shade,
         group,batch,location,margin,each,at,panel,halo}=tools;
  function landmarks(first,step,draw){
    each(first,step,s=>{
      if(s>=first&&s<course.length-25)draw(s,((s-first)/step)%2?1:-1);
    });
  }
  // Extrude a coloured profile along the road. Downstream heights use
  // continuous functions of station so adjacent chunks meet exactly.
  function slope(k,profile,step=4){
    let last;
    for(let s=from;s<=to;s+=step){
      const x=margin(s,k), next=profile(s).map(([d,y,c])=>at(solid,s,x+k*d,y,c));
      if(last)for(let j=1;j<next.length;j++)solid.quad(last[j-1],last[j],next[j],next[j-1]);
      last=next;
    }
  }
  function span(s){
    const l=margin(s,-1),r=margin(s,1);
    place(s,(l+r)/2);
    return (r-l)*.5;
  }
  function line(b,x,y,z,u,w,q,r,c,alpha=1){
    const len=Math.hypot(u-x,w-y)||1,dx=(y-w)*r/len,dy=(u-x)*r/len;
    const p=(a,j)=>v((a?u:x)+dx*j,(a?w:y)+dy*j,a?q:z,c,1,b,alpha);
    b.quad(p(0,-1),p(0,1),p(1,1),p(1,-1));
  }
  // A lathed surface with optional coloured gores. Each ring can lean
  // independently, allowing curved chimneys and a scalloped balloon skirt.
  function lathe(x,y,z,rings,n,color,b=solid){
    let lo;
    for(let j=0;j<rings.length;j++){
      const [h,r,lean=0,flat=1]=rings[j];
      const hi=[];
      for(let i=0;i<n;i++){
        const phi=i*tau/n;
        hi.push([x+lean+r*sin(phi),y+h,z+r*cos(phi)*flat]);
      }
      if(j)for(let i=0;i<n;i++){
        const next=(i+1)%n,c=typeof color==='function'?color(i,j-1):color;
        const pt=(row,k,m)=>v(...row[k],c,m,b);
        b.quad(pt(lo,i,.8),pt(lo,next,.8),pt(hi,next,1),pt(hi,i,1));
      }
      lo=hi;
    }
  }

  function spillway(){
    const red=0xf13b28,steel=0x566d7b,cement=0xbbc9c5,water=0x20bace;
    for(const k of sides){
      // Alternating concrete retaining wall and open gorge.
      const height=s=>1+max(0,10*sin(s*.017*k+3.4)-1.5);
      slope(k,s=>{
        const h=height(s);
        return [[.3,-.2,steel],[2.6,-.14,0x687b81],[2.6,h,cement],[3.7,h,0xd2dad4],
                [4.4,h-5,steel],[6,-12,0x314f64],[19,-24,0x1c5264],[34,-24,water]];
      });
      each(2,8,s=>{
        const h=height(s);
        location(s,k,2.4);
        box(0,h*.42,0,.88,h*1.2+1.4,1.1,cement);
        box(0,h+.45,0,1.03,.45,1.22,red);
        if(h>2.2)box(0,h*.48,0,1.05,1.1,1.2,steel);
        box(0,h+.82,0,.32,.19,.32,0xffd65a,glow);
      });
      // Paired high-pressure feed pipes, each fitted with collar bands.
      for(const y of [.44,1.19]){
        slope(k,()=>[[2.2,y-.34,iron],[1.76,y-.24,steel],[1.64,y+.13,0xb0d6e4],
                      [1.9,y+.35,cement],[2.2,y+.34,steel]]);
        each(5,8,s=>{
          location(s,k,1.96);
          box(0,y,0,.79,.79,.23,y<1?iron:red);
        });
      }
      each(k<0?2:22,44,s=>{
        if(k>0&&s<68)return;
        location(s,k,10);
        const h=range(2,9);
        taper(0,-21,0,4.52,h+21,3.13,0x7994a5,10);
        taper(0,h-1.8,0,3.34,1.6,3.35,iron,10);
        taper(0,h-.25,0,3.64,.39,3.65,red,10);
        taper(0,h,0,2.2,.8,1.82,steel,10);
        for(let i=-2;i<=2;i++)panel(glow,.84*i,h-1,3.18,.54,.65,0x82e9ff);
      });
    }
    landmarks(27,192,s=>{
      const w=span(s)+1.6,h=9.3;
      for(const k of sides){
        const x=k*w;
        box(x,-.6,0,2.4,4.5,4.8,steel);
        for(const j of sides){
          beam(x,1,j*1.96,x,h,j*.36,.62,red);
          box(x,1.26,j*1.96,1.35,.66,1.46,iron);
          for(let n=-1;n<=1;n++)line(glow,x+n*.36-.14,1,j*2.7,x+n*.36+.14,1.52,j*2.7,.086,0xffbb2a);
        }
        beam(x,h*.5,0,x-k*2.4,h,0,.24,red);
        box(x,h+2.3,0,.2,.53,.24,0xff9357,glow);
        halo(x,h+2.46,.19,1.63,0xff5322,.66);
      }
      box(0,h,0,2*w+2.8,.63,1.77,red);
      box(0,h+1.76,0,2*w+2.8,.36,1.46,red);
      const count=Math.round(w*1.34);
      for(let i=0;i<count;i++){
        const x=w*(i*2/count-1),d=2*w/count;
        beam(x,h+.2,.44,x+d*.5,h+1.66,.44,.14,red);
        beam(x+d*.5,h+1.66,.44,x+d,h+.2,.44,.14,red);
      }
      box(-w*.61,h-.75,.2,2.52,2.3,2.2,red);
      panel(glow,-w*.61,h-.63,1.34,2.29,1.45,iron);
      for(const k of [-1,0,1])panel(glow,-w*.61+k*.71,h-.6,1.35,.57,1.08,0x93d1db);
      for(const k of sides)beam(w*.44+k*.35,h,0,w*.44+k*.2,6.76,0,.04,iron);
      box(w*.44,6.6,0,1.2,.61,.44,0xffae22);
    });
    landmarks(62,96,(s,k)=>{
      location(s,k,11.8,-k*1.15);
      const h=range(12,21);
      box(0,-1,-2,16,h*2+2,4,steel);
      box(0,h,-1,16,1.3,4.3,cement);
      for(const j of [-1,0,1]){
        const x=j*4.85;
        box(x,h-2.8,.14,4.1,4.9,2.5,iron);
        box(x,h-1,1.45,4.3,1.2,.66,red);
        for(let i=0;i<9;i++){
          const a=x-1.87+.42*i,reach=range(2.8,4),crest=h-range(2.2,2.6);
          const color=pick([0x42bfda,0x8ce5ef,0xedffff,0x5ad6de]);
          let last;
          for(const [y,z,c] of [[crest,1.2,water],[crest-.62,2.6,0xe8feff],[crest-2.5,reach,color],[-17,reach+.15,0x499cc5]]){
            const p=v(a,y,z,c,1,glow);v(a+.48,y,z,c,1,glow);
            if(last!=null)glow.quad(last,last+1,p+1,p);
            last=p;
          }
          line(glow,a,crest-range(2,6),reach+.03,a+.07,range(-13,0),reach+.19,.065,0xcaffff);
        }
      }
      for(const j of [-1.5,-.5,.5,1.5])box(j*4.85,-3,1.3,.8,2*h+8,4.6,cement);
    });
  }

  function medina(){
    const date=0x4a2636,saffron=0xffb13a,tile=0x168585;
    const stucco=[0xd87252,0xe89361,0xebad79,0xb95b45,0xc56643];
    const dyes=[0x33c0ab,0xee4835,0x994988,0x2777a7,0xe19d35];
    // Painted voussoirs around a pointed entrance.
    function arch(x,y,z,r,h,t,body,rim,n){
      const edge=(j,d)=>{
        const t=PI*j/n;
        return [x+(r+d)*cos(t),y+(h+d)*sin(t)*(1-.31*abs(cos(t)))];
      };
      for(let i=0;i<n;i++){
        const p=(j,d,c)=>v(...edge(j,d),z,c,1,glow);
        const c=i%2?rim:ivory;
        glow.quad(p(i,0,c),p(i,t,c),p(i+1,t,c),p(i+1,0,c));
        if(body)glow.tri(p(i,0,body),p(i+1,0,body),v(x,y,z,body,1,glow));
      }
    }
    function lamp(x,y,z,r){
      const c=pick([0xff7446,0xffbb36,0xff5985,0xffbc44]);
      const node=(dx,dy,t)=>v(x+dx*r,y+dy*r,z,t,1,glow);
      const l=node(-1,0,c),u=node(0,1.65,ivory),d=node(0,-1.7,ivory),a=node(1,0,c);
      glow.quad(l,u,a,d);
      panel(glow,x,y,z+.021,.72*r,1.52*r,0xffffbd);
      for(const k of sides)panel(glow,x,y+k*1.44*r,z+.04,r,r*.34,saffron);
      halo(x,y,z+.08,4.25*r,c,.46);
    }
    for(const k of sides){
      slope(k,()=>[[.38,-.22,date],[3,-.12,0xbd7352],[10,-.6,date],[14,-7,0x473148]]);
      each(k<0?3:6,8,s=>{
        if((k>0&&s<46)||sin(s*.039+k)>.89){
          if((s>42||k<0)&&rand()<.52){
            location(s,k,3.8);
            palm(range(5,7));
          }
          return;
        }
        location(s,k,5.21,-k*PI/2);
        const h=range(6,11),c=pick(stucco),dye=pick(dyes);
        box(0,(h-5)*.5,0,8.18,h+5,5.74,c);
        box(0,h-.52,0,8.3,.23,6,0x893933);
        box(0,h-.2,0,8.4,.3,6.11,0xf8b373);
        for(let j=-3;j<=3;j+=1.5)box(j,h+.31,2.64,.72,.69,.54,c);
        for(const x of [-2.6,0,2.6]){
          panel(glow,x,4.81,2.9,1.23,1.37,date);
          arch(x,5.47,2.9,.62,.72,.13,0x6e2f35,0xd88053,6);
          if(rand()<.57)panel(glow,x,4.81,2.924,.82,1.16,saffron);
          panel(glow,x,4.81,2.94,.12,1.32,date);
          box(x,4.08,3,1.52,.19,.52,0xe69c6e);
        }
        if(rand()<.75){
          panel(glow,0,.6,2.916,5.86,4.85,date);
          // Striped canvas folds terminating in a pointed valance.
          for(let i=0;i<9;i++){
            const a=i*.72-3.24,b=a+.72,col=i%2?ivory:dye;
            const p=(x,y,z,f=1)=>v(x,y,z,col,f,glow);
            const left=p(a,2.88,4.25),right=p(b,2.88,4.25);
            glow.quad(p(a,3.74,2.9,.68),left,right,p(b,3.74,2.9,.68));
            glow.tri(left,right,p(a+.36,2.44,4.25,.62));
          }
          box(0,-.15,3.5,5.7,1.87,1.1,0x8d4432);
          for(let i=-2;i<=2;i++){
            tuft(i,.82,3.5,.59,.63,pick([0xffc126,0xff722a,0xf42a2a,0xb0d643]),5);
            lamp(i*1.3,2.04,3.59,.23);
          }
        }else{
          panel(glow,0,.4,2.9,2.68,3.5,0x144e5b);
          arch(0,2.15,2.9,1.34,1.62,.24,0x144e5b,tile,12);
          for(const j of sides){
            panel(glow,j*1.46,.4,2.9,.24,3.5,ivory);
            lamp(j*2.25,2.4,3.04,.39);
          }
        }
      });
    }
    landmarks(16,26,s=>{
      const w=span(s)+2.8;
      for(const k of sides)beam(k*w,-2,0,k*w,8.36,0,.083,date);
      for(let j=-4;j<=4;j++){
        const x=w*j*.2,y=6.76+.06*j*j;
        line(glow,x-w*.1,y+.015*(1-4*j),0,x+w*.1,y+.015*(1+4*j),0,.028,date);
        if(j%2){
          const color=pick(dyes);
          glow.tri(v(x-.44,y,0,color,1,glow),v(x+.44,y,0,color,1,glow),v(x,y-.78,.09,color,.66,glow));
        }else{
          line(glow,x,y,0,x,y-.61,0,.024,date);
          lamp(x,y-.92,0,.34);
        }
      }
    });
    landmarks(31,117,s=>{
      const r=span(s)+1.02;
      for(const k of sides){
        box(k*(r+1.75),2,0,3.46,14.6,2.5,0xdd7449);
        box(k*(r+1.75),9.62,0,3.76,.66,2.8,tile);
        box(k*(r+1.75),10.28,0,2.8,1,2.18,0xe39162);
        panel(glow,k*(r+1.71),5.8,1.28,2.04,4.6,0x983632);
        lamp(k*(r+1.71),5.89,1.41,.72);
      }
      box(0,8.57,0,r*2+.3,1.68,2.26,0xeb9259);
      box(0,9.31,0,r*2+.3,.27,2.45,ivory);
      for(let i=-4;i<=4;i++)box(i,9.84,0,.64,.81,2,0xdb724e);
      arch(0,4.22,1.18,r,3.6,.54,null,tile,22);
      for(let j=0;j<22;j++){
        const p=(i,top)=>{
          const a=PI*i/22;
          return v((r+.5)*cos(a),top?8.26:4.2+4*sin(a)*(1-.31*abs(cos(a))),1.15,0xdc794d);
        };
        solid.quad(p(j,0),p(j,1),p(j+1,1),p(j+1,0));
      }
    });
  }

  function pelagic(){
    const cyan=0x54fefa,navy=0x073759,pink=0xff5bcc;
    // The pressure hoops flare to follow the outer lines of both decks.
    // A translucent skin just above the knee joint catches reflected blue.
    landmarks(9,14,s=>{
      if(s%210>118||course.forks.some(f=>abs(s-f.from+20)<12))return;
      const w=span(s)+1.35,h=min(w+1.2,12);
      const bank=point(s,1).y-point(s,0).y;
      const node=(a,d,z,c,b=solid,l=1,alpha=1)=>
        v((w+d)*sin(a),.74+(h+d)*cos(a)+bank*(w+d)*sin(a),z,c,l,b,alpha);
      for(let i=-10;i<10;i++){
        const a=i*PI/16,d=(i+1)*PI/16;
        const cap=abs(i+.5)>8.5||abs(i+.5)<1.5;
        const edge=cap?.74:.37;
        const c=cap?0x18759a:0x31537c;
        solid.quad(node(a,0,.26,c),node(d,0,.26,c),node(d,edge,.26,c),node(a,edge,.26,c));
        solid.quad(node(a,0,.26,navy),node(d,0,.26,navy),node(d,0,-.41,navy),node(a,0,-.41,navy));
        const color=cap?0x96fff6:0x298da2;
        glow.quad(node(a,.06,.28,color,glow),node(d,.06,.28,color,glow),
                  node(d,.19,.28,color,glow),node(a,.19,.28,color,glow));
        if(abs(i+.5)>3)shade.quad(node(a,.12,0,cyan,shade,1,.17),node(d,.12,0,cyan,shade,1,.17),
          node(d,.12,-2.86,cyan,shade,1,0),node(a,.12,-2.86,cyan,shade,1,0));
      }
      for(const k of sides){
        box(w*k,-1.25,0,1,4,1.44,navy);
        panel(glow,w*k,0,.74,.37,1.31,cyan);
        halo(w*k,.4,.76,1.85,cyan,.49);
      }
    });
    landmarks(24,91,(s,k)=>{
      for(const side of sides){
        if(side>0&&s<26)continue;
        location(s,side,8,side*-.35,side===k?1:.67);
        for(let j=0;j<3;j++){
          const color=pick([pink,0xa993ff,0x69fbff]),x=side*3*j,y=range(.8,8),z=-5*j;
          const r=j?.96:2.12;
          lathe(x,y,z,[[0,r],[r*.19,r*1.02],[r*.7,r*.72],[r*.85,r*.48],[r*.9,0]],10,
            (i,t)=>t===0?ivory:i%2===0?color:0x6b7eff,glow);
          for(let i=0;i<9;i++){
            const a=tau*i/9,len=range(1.4,3.31);
            const p=t=>[x+r*(.76*cos(a)+.18*sin(t*1.7+i)),y-t*r*len/5,z+.74*r*sin(a)];
            for(let u=0;u<5;u++)line(glow,...p(u),...p(u+1),r*(.044-.006*u),i%3?color:0xfffac7);
          }
          halo(x,y+r*.29,z+r,r*2.5,color,.53);
        }
      }
    });
    landmarks(119,211,(s,k)=>{
      location(s,k,16,-k*.14);
      // Tapered back, white lower jaw, slim pectorals and forked flukes.
      const body=[[-11,0,.56],[-8,.32,1.68],[-3,.1,2.6],[2,-.44,2.4],
                  [6,-.6,1.46],[10,-.1,.7],[13,1.7,.42]];
      const h=range(6.6,10);
      let prev;
      for(const [u,lift,r] of body){
        const row=[];
        for(let i=0;i<10;i++){
          const a=tau*i/10;
          row.push(v(k*u,h+lift+r*cos(a),r*.82*sin(a),i===4||i===5||i===6?0xaeede5:0x25658f,1,glow));
        }
        if(prev)for(let i=0;i<10;i++){
          const j=(i+1)%10;
          glow.quad(prev[i],prev[j],row[j],row[i]);
        }
        prev=row;
      }
      for(const j of sides){
        const wing=(x,y,z,c=0x347d94)=>v(k*x,h+y,z*j,c,1,glow);
        glow.quad(wing(12.42,1.56,0),wing(12.78,2.86,2.5),wing(16,3.88,4.74),wing(14,1.4,0));
        glow.quad(wing(-5,-.43,1),wing(-3,-.74,1.92),wing(.74,-3.72,5),wing(-1.52,-3.18,4.6,0xa4ebff));
        for(let i=0;i<6;i++)line(glow,-k*(3+i*.8),h-.9,1.87-i*.16,
          -k*(2+i*.72),h-.77,2-i*.16,.052,cyan);
      }
      panel(glow,-k*8,h+.12,1.44,.56,.32,navy);
    });
    for(const k of sides){
      each(k<0?5:14,16,s=>{
        location(s,k,4.61);
        const c=pick([pink,0xfd7662,0x5cffd1,0x8a7aff]);
        tuft(k,-3.5,0,3.39,3,navy,7);
        for(let i=-2;i<=2;i++){
          const x=i*.64,h=range(.54,2.9);
          beam(x,-2,0,x*1.34,h*.7,.65,.19,0x773b86);
          for(let j=0;j<4;j++){
            const a=h*(j+1)/5-.4,d=x*1.21+sin(i)*.16;
            line(glow,d,a,.72,d+.45*cos(3*j),a+.53,.74,.083,c);
          }
          tuft(x*1.34,h*.7,.65,.27,.38,c,4);
          halo(x*1.34,h*.7,.98,.94,c,.36);
        }
        if(s%128>80){
          for(const j of sides){
            const h=range(3,12);
            taper(k*4,-9,j*3,1.47,h+9,1.2,0x377d87,8);
            box(k*4,h,j*3,3.05,.95,3.05,0x388593);
            box(k*4,h-.89,j*3,2.6,.23,2.63,0x56dfdf,glow);
          }
        }
      });
      each(k<0?34:73,77,s=>{
        location(s,k,8.1,-k*.12);
        for(let i=0;i<26;i++){
          const y=range(.3,4)+i*.27,x=range(-3,5),z=range(-4,3);
          const p=(dx,dy,c)=>v(x+dx*k,y+dy,z,c,1,glow);
          const c=pick([0xffbf7c,0x7adadb,0x87f7ed]);
          glow.quad(p(-.6,0,c),p(0,.26,c),p(.66,0,0x2ba4c2),p(0,-.21,c));
          glow.tri(p(.48,0,c),p(.84,.28,c),p(.84,-.28,c));
        }
      });
    }
  }

  function valley(){
    const cream=0xffe4a5,almond=0xdd9765,vine=0x698842;
    const colours=[[0xe64830,0x0b889a],[0xed5a61,0x702977],[0xe87d27,0xa64227],[0x26828a,0x373b84]];
    function balloon(y,palette){
      const [a,b]=palette;
      lathe(0,y,0,[[0,1.08],[1.5,1.91],[3.2,3.35],[4.06,4.05],[5,4.55],[6.5,4.95],
        [7.94,4.99],[9.68,4.37],[10.49,3.68],[11.38,2.35],[11.75,1.06],[11.85,0]],20,
        (i,t)=>t===0||t===7||t===10?b:t===3||t===5?(i%2?cream:b):
          t===4?(i%2?b:cream):i%4<2?a:cream);
      for(const j of sides)for(const k of sides)beam(j*.61,y-1.99,k*.47,j*.76,y,k*.68,.038,iron);
      box(0,y-2.52,0,1.54,1.18,1.25,0x9a4d31);
      box(0,y-2,0,1.59,.21,1.32,cream);
      taper(0,y-1.1,0,.11,1.39,.31,0xffe260,6,0,1,glow);
      halo(0,y-.51,.29,1.68,0xff8f2b,.6);
    }
    landmarks(38,113,(s,k)=>{
      location(s,k,10.51,0,range(.9,1.13));
      balloon(range(4.2,10),pick(colours));
      location(s+9,k,28.1,0,.74);
      balloon(range(19,35),pick(colours));
    });
    for(const k of sides){
      slope(k,s=>{
        const u=sin(s*.026-k),height=3.1*u-1;
        return [[.42,-.19,0xd2a560],[2.6,-.09,0xe2b965],[5,.59,vine],
          [8,height,0xb49a55],[10,height,0xc79261],[10,height-.96,almond],
          [14,height-.96,vine],[17,height-2,0x928443],[20,height-2,0xae8d46],
          [20,height-3.52,almond],[28,height-3.52,0xc8b763],[42,height-7,0xa48264]];
      });
      each(k<0?3:9,6,s=>{
        location(s,k,3.38);
        if(sin(s*.046+k)>.33){
          const h=range(3.81,7.42);
          beam(0,-1,0,0,h*.8,0,.17,0x784528);
          tuft(0,h*.48,0,1.01,h*.49,0x3e6446,6);
          tuft(0,h*.64,0,.74,h*.47,0x5d8035,5);
        }else{
          tuft(0,.52,0,1.72,1.06,pick([0xc47941,vine,0x9ba044]),6);
          for(let i=0;i<6;i++)tuft(-k*range(.6,1.23),range(.5,1.36),range(-1,1),.18,.18,
             pick([0xfff1a0,0xff7d63,0xfb4e53]),4);
        }
      });
      // Follow the uneven terrace with trellises instead of suspending
      // horizontal props above the falling ground on the fast straights.
      for(const [d,drop] of [[8.91,0],[12.39,.96],[18.56,2]]){
        const height=s=>3.1*sin(s*.026-k)-1-drop;
        slope(k,s=>{
          const y=height(s)+.52+.19*cos(s*1.16);
          return [[d-.56,y-.65,vine],[d-.76,y,vine],[d,y+.36,0xb4b84a],
            [d+.66,y+.09,0x899740],[d+.53,y-.68,vine]];
        },2);
        each(0,8,s=>{
          location(s,k,d);
          box(0,height(s)+.48,0,.13,1.5,.12,0x765538);
        });
      }
      // Hollowed-out tuff spires with bands of harder capstone.
      each(k<0?17:59,63,s=>{
        if(k>0&&s<44)return;
        for(let j=0;j<3;j++){
          const r=range(2.7,4.45),h=range(4.95,13.6);
          location(s+j*6,k,13+j*5.8,range(-.22,.22));
          const shift=range(-1.5,1.5);
          lathe(0,-5,0,[[0,1.73*r],[5,r],[5+h*.51,.64*r,shift*.37],[5+h*.78,r*.49,shift],
            [5+h*.86,r*.45,shift],[5+h*.89,r*.62,shift],[5+h*.95,r*.56,shift],
            [5+h*1.07,0,shift]],8,(_,t)=>[almond,0xf3b884,0xffd79f,cream,0x9f604a,0x96563a,0xcd8254][t]);
          for(let q=-1;q<=1;q+=2)panel(glow,shift*.38+q*.71,h*.42,r*.68,.68,.98,0x804339);
        }
      });
    }
  }

  function patagonia(){
    const white=0xe3ecf7,citrus=0xffc130,slate=0x39435e,clay=0xab5444;
    const rotors=[];
    landmarks(49,89,(s,k)=>{
      const h=range(16.6,24.2),x=margin(s,k,17.81),yaw=-k*.26;
      place(s,x,yaw);
      const a=point(s,x,h),p=point(s+.4,x,h),angle=Math.atan2(a.x-p.x,a.z-p.z)+yaw;
      taper(0,-32,0,6.5,31,4.25,slate,7,.07);
      taper(0,-2,0,3.95,2.35,3.45,0x758096);
      taper(0,.1,0,1.11,h,.61,white,9);
      taper(0,1.6,0,1.16,.78,1.16,clay,9);
      box(0,h,0,1.82,1.7,3.82,white);
      box(0,h+.97,0,.22,.42,.22,0xff3e33,glow);
      halo(0,h+1.19,.2,1.72,0xff4426,.66);
      tuft(0,h,2.06,1.14,1.06,white,8);
      // Rigid rotor, one mesh shared by all three blades. Local Z remains
      // the drive shaft even where the course changes heading.
      const rotor=batch();
      for(let j=0;j<3;j++){
        const phi=j*tau/3;
        function node(r,w,z,c,light=1){
          return rotor.vertex(w*cos(phi)+r*sin(phi),r*cos(phi)-w*sin(phi),z,c,light);
        }
        const profile=[[.2,.26,0],[2.86,.85,0],[9.61,.49,-.35],[10.69,.43,-.46],
                       [11.73,.36,-.58],[12.8,.12,-.72]];
        for(let n=1;n<profile.length;n++){
          const c=n>=3&&n%2?0xf54b32:0xf3f8ff;
          const tip=(i,k)=>{const [r,w,d]=profile[i];return node(r,d+k*w,k?0:.27,c,k===1?.65:1);};
          for(const k of sides)rotor.quad(tip(n-1,0),tip(n-1,k),tip(n,k),tip(n,0));
        }
      }
      rotor.finish(group,'solid');
      const mesh=group.children[group.children.length-1];
      mesh.position.set(a.x+sin(angle)*2,a.y,a.z+cos(angle)*2);
      mesh.rotation.set(0,angle,range(0,PI),'YXZ');
      rotors.push(mesh);
    });
    if(rotors.length)group.userData.animate=(dt,motion)=>{
      for(const rotor of rotors)rotor.rotation.z-=dt*motion*1.45;
    };
    // Each sock is anchored upwind. The first warning comes a few metres
    // early and subsequent ones stop at the exact end of the gust.
    for(const {from:begin,to:end,force} of course.gusts){
      const dir=Math.sign(force);
      for(let s=begin-11;s<=end;s+=23){
        if(s<from||s>=to)continue;
        location(s,-dir,1.86);
        box(0,2.35,0,.16,7.95,.16,iron);
        box(0,1.04,0,.3,2.6,.3,citrus);
        box(0,6.36,0,.32,.24,.32,0xffe663,glow);
        const y=5.53;
        for(const j of sides)beam(0,y,0,dir*.63,y+.46*j,0,.042,iron);
        for(let i=0;i<7;i++){
          const c=i%2?iron:citrus;
          const sock=(n,t)=>{
            const r=.49-n*.043;
            return v(dir*(.63+n*.43),y+r*sin(t*tau/8)+.15*sin(n*.76)-n*.024,
                     r*cos(t*tau/8)-n*.1,c,.81+.19*sin(t*tau/8),glow);
          };
          for(let j=0;j<8;j++)glow.quad(sock(i,j),sock(i,j+1),sock(i+1,j+1),sock(i+1,j));
        }
        halo(0,6.48,.36,1.24,citrus,.51);
      }
    }
    for(const k of sides){
      slope(k,s=>{
        const h=max(0,sin(s*.029-k)*8.1+sin(s*.056)*2.3-1.1);
        return [[.43,-.34,slate],[3,-.09,0x4c5956],[5,h*.21-.52,0x728055],
          [10,h-2,0x4e5272],[12,h-1,0x717f98],[13,h-2,0x454c6e],
          [16,-6,0x30365a],[25,-20,0x272a44]];
      });
      each(k<0?6:11,8,s=>{
        location(s,k,6);
        const h=max(.9,1+sin(s*.029-k)*4);
        if(s<78&&k===1)return;
        for(let i=0;i<3;i++){
          const r=range(1.16,2.17);
          const x=range(-1.62,1.62),z=range(-1,3);
          taper(x,-3,z,r*1.36,3+h,.72*r,pick([0x44405a,0x3d4459,0x505974]),5,.15,1.32);
          taper(x,h-.55,z,r*.78,.8,r*.7,0x827c63,5,.09,1.29);
        }
      });
      each(k<0?3:1,3,s=>{
        location(s,k,range(1.9,3.4));
        const c=pick([0xdd9239,0x9e9c64,0x899654]);
        for(let i=0;i<12;i++){
          const x=range(-.62,.62),z=range(-.72,.72);
          const low=v(x,-.24,z,c,.44);
          v(x+.15,-.24,z+.15,c,.54);v(x+.48,range(.32,.98),z,c,1.3);
          solid.tri(low,low+1,low+2);
        }
      });
    }
  }

  switch(course.id){
    case 'dam': return spillway();
    case 'bazaar': return medina();
    case 'glow': return pelagic();
    case 'orchard': return valley();
    case 'storm': return patagonia();
  }
}
