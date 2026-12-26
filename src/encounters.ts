import {rideHeight,terrain,type Obstacle} from './race'

type Shape=(color:number,x:number,y:number,z:number,w:number,h?:number,d?:number,rx?:number,ry?:number,rz?:number)=>void
type Shapes=Record<'ball'|'flare'|'block'|'grit'|'disk'|'halo'|'dust'|'fang',Shape>
const tau=Math.PI*2,black=0x172033,white=0xf4fbff,fire=0xff4812,gold=0xffc32a
const unit=(n:number)=>Math.max(0,Math.min(1,n))
const fract=(n:number)=>n-Math.floor(n)

// All distances here are relative to a lane's contact point. The runners move towards -Z.
export function createEncounters({ball,flare,block,grit,disk,halo,dust,fang}:Shapes){
  function splash(age:number,z:number,tint:number,spread=1){
    const u=age/.85
    if(u<0||u>1)return
    for(let i=0;i<16;i++){
      const a=i*2.4,r=(.17+i%5*.28)*u*spread
      const size=(1-u)*(.09+i%4*.05)
      block(i%3?tint:white,Math.sin(a)*r,.14+u*(1-u)*(4+i%6),z+Math.cos(a)*r,size,size*1.47,size*1.4,a+u*6,a,u*7)
    }
  }
  function ice(age:number,split:boolean){
    const open=split?unit(age*6):0
    ball(0x168ace,0,.04,-3.4,.88,.06,5)
    ball(open?0x06294f:0x87fcff,0,.076,-3.4,.79,.04,4.8)
    for(let i=0;i<9;i++){
      const dir=i%2?1:-1
      block(split?0x103677:0xeaffff,.22*dir,.12,-i+.3,.055,.03,1.46,0,.88*dir)
      if(split)block(0xc4f8ff,.72*dir,.12+open*.16,-i+.4,.43,.14,.82,open*.5,.2,dir*open*.6)
    }
    if(split)splash(age,0,0x69e7ff)
  }
  function avalanche(age:number,z:number,dodged:boolean){
    if(age< -2.4||age>2.2)return
    for(let i=0;i<3;i++){
      const a=age-i*.09,b=a*9-i*.74
      const x=Math.sin(i*4.4+age*2)*.56
      ball(i===0?0xe5faff:0xb7def9,x,.65+i*.24,b,.96,.82,1.04,age*11)
      block(0x94cfed,x,.67+i*.24,b,1.4,.37,1.46,age*11,0,i)
      dust(white,x,1,b-.9,1.62,1.85,2.42)
      for(let j=0;j<5;j++){
        const f=fract(age*1.9+j*.23)
        grit(white,x+Math.sin(j*5)*1.2,.7+f*1.55,b-f*2,.28,.22,.36,i,age*6,j)
      }
    }
    splash(age,0,white,1.45)
    if(!dodged&&age>0&&age<1.85)for(let i=0;i<8;i++){
      const u=fract(i*.61+age*2)
      ball(white,.55*Math.sin(4*i),.2+u*.7,z+u*2,.37*(1-u))
    }
  }
  function penguin(age:number){
    const z=age*10,hop=.07*Math.abs(Math.sin(age*17))
    disk(black,0,.04,z,.49,1,.73)
    ball(black,0,.56+hop,z,.46,.54,.51,.64)
    ball(white,0,.49+hop,z+.24,.39,.42,.42,.6)
    ball(black,0,.99+hop,z+.32,.44,.41,.41)
    ball(0xff8b00,0,.91+hop,z+.73,.18,.082,.21)
    for(const s of [-1,1]){
      const kick=s*Math.sin(age*20)
      ball(white,s*.176,1.045+hop,z+.644,.155,.176,.088)
      ball(black,s*.164,1.075+hop,z+.727,.064,.078,.045)
      ball(0xff9e0f,s*.19,.13+.09*kick,z+.28*kick,.178,.094,.29)
      ball(black,s*.506,.58+.12*kick,z,.12,.406,.16,.45,0,s*(1.04+kick*.43))
    }
    splash(age,0,0x78e8ff)
  }
  function volcano(age:number,meteor:boolean,steam:boolean,offset:number){
    const rim=steam?0x00ecff:fire,hot=steam?0xc2ffff:gold
    disk(black,0,.036,0,.89,1,1.24)
    halo(rim,0,.112,0,.8,1,1.21)
    if(meteor){
      halo(gold,0,.14,0,.52+.12*Math.sin(age*18),1,.69)
      for(let i=0;i<4;i++)block(fire,0,.13,0,.064,.05,1.85,0,i*Math.PI/2)
      if(age<-.95)return
      const y=.56+Math.max(0,-age)*17,z=age<0?age*5:0
      const size=1-unit(age*1.6)
      if(size>0){
        flare(fire,0,y,z,.87*size)
        for(let i=0;i<8;i++){
          const a=i*2.4+age*4
          ball(0x421e2a,.48*Math.sin(a)*size,y+.38*Math.cos(i)*size,z+.5*Math.cos(a)*size,.5*size)
        }
        for(let i=1;i<7;i++)flare(i%2?fire:gold,0,y+i*.72,z-i*.22,(.7-i*.09)*size,.85*size,(.7-i*.09)*size,-.25)
      }
    }else{
      for(let i=0;i<10;i++){
        const x=.69*Math.sin(i*tau/10),z=.96*Math.cos(i*tau/10)
        ball(0x332135,x,.105,z,.23,.2,.31)
      }
      flare(rim,0,.11,0,.63,.07,.8)
    }
    if(steam&&age>0&&age<terrain.geyser.seconds){
      // Show the arc with droplets following the runner as the vent falls behind.
      for(let i=0;i<36;i++){
        const lag=fract(i*.617+age*1.3)*.57,at=age-lag
        if(at<=0)continue
        const x=Math.sin(i*3.8)*(.25+lag),y=rideHeight('geyser',at)-lag*lag*5
        const z=-offset*at/age
        if(y>.04)flare(i%3?rim:white,x,y,z,.064,.09,.29)
      }
    }
    const height=age<0?.25+.22*Math.sin(age*23):(.36+(steam?6.2:meteor?2.1:3.4)*Math.sin(unit(age*(steam?1.14:2)+.24)*Math.PI))*(1-unit(age-.3))
    if(height<=0)return
    splash(age,0,hot)
    for(let i=0;i<9;i++){
      const u=fract(i*.62+age*1.8),a=i*2.4
      flare(i%2?hot:rim,Math.sin(a)*u*.47,.14+u*height,Math.cos(a)*u*.55,.24*(1-u)+.08,.14+height*.26,.17)
      grit(hot,.79*Math.sin(a)*u,.18+u*height*1.5,.75*Math.cos(a)*u,.08,.38,.08,0,0,.54*Math.sin(a))
    }
    if(age>0)dust(steam?white:0x562332,0,height+1,0,1.4,1,1.2)
  }
  function gorilla(age:number,z:number,escaped:boolean){
    if(age< -1.4||age>2.7)return
    const cycle=age*12,coat=0x39252f,skin=0x92533d
    const gap=1.24+4*unit((1.08-age)/2)+Math.max(0,-age)*6+(escaped?Math.max(0,age-.3)*5:Math.max(0,age-1.95)*9)
    const b=z+gap,h=1.2+.14*Math.cos(cycle*2)
    disk(black,0,.053,b,.88,1,1.07)
    ball(coat,0,h,b,.73,.9,.69)
    ball(skin,0,h-.08,b-.46,.56,.66,.25)
    ball(coat,0,h+.77,b-.29,.62,.69,.63)
    ball(skin,0,h+.65,b-.73,.52,.42,.26)
    ball(black,0,h+.74,b-.98,.23,.106,.085)
    ball(0x3d121d,0,h+.52,b-.956,.3,.138,.05)
    for(const s of [-1,1]){
      const step=s*Math.sin(cycle),reach=escaped?0:unit((age-.84)*4)*unit((2.25-age)*3)
      ball(coat,s*.39,.56,b+.32*step,.276,.54,.36,step*.48)
      ball(coat,s*.71,h,b-.17,.36,.53,.39)
      ball(coat,s*.79,h-.46+reach*.5,b-.37-step*.35-reach*.5,.27,.72,.34,.4+step*.53+reach*.9)
      ball(0x4e3132,s*.75,.36+.31*(1+step)+reach*.77,b-.63-step*.75-reach*.62,.33)
      ball(gold,s*.2,h+.99,b-.855,.117,.093,.052)
      ball(black,s*.2,h+.98,b-.907,.045)
      ball(0x291f25,s*.21,h+1.08,b-.884,.21,.078,.078,0,0,s*.31)
      fang(white,s*.17,h+.54,b-1,.057,.19,.061,Math.PI)
    }
    if(!escaped)splash(age-1.05,z,0xffd236)
  }
  function peel(age:number){
    const lift=unit(age*5)*(1-unit(age-.4))
    for(let i=0;i<4;i++){
      const a=i*tau/4+.5,x=Math.sin(a),z=Math.cos(a)
      ball(0xffbc0e,x*.32,.159+lift,z*.32,.17,.108,.39,-.36,a)
      ball(0xffee65,x*.64,.128+lift,z*.64,.13,.064,.23,.54,a)
    }
    ball(0xffdf19,0,.36+lift,0,.14,.35,.15,.3)
    ball(0x572930,0,.68+lift,.08,.084)
    splash(age,0,gold)
  }
  function crocodile(age:number,offset:number,escaped:boolean){
    ball(0x153e43,0,.04,-3.9,.91,.064,6)
    ball(0x0b9879,0,.075,-3.9,.79,.07,5.8)
    const snap=unit((age+.35)*3)*unit((1.5-age)*3)
    const z=escaped?-1:-1-Math.max(0,offset)*snap
    ball(0x327532,0,.31,z-1.25,.61,.37,1.34)
    for(let j=0;j<5;j++)fang(0x7da937,0,.7,z-.69-j*.35,.17,.36,.24)
    ball(0xc0d147,0,.24,z+.54,.54,.135,.85)
    ball(0x9b2023,0,.32,z+.57,.46,.075,.77)
    const angle=.12+.68*(1-snap)+.1*Math.sin(age*18)
    ball(0x568e29,0,.5+angle*.55,z+.49,.52,.185,.86,-angle)
    for(const s of [-1,1]){
      ball(0x46751f,s*.34,.73,z-.14,.23)
      ball(0xffd91b,s*.34,.808,z-.008,.136)
      ball(black,s*.34,.817,z+.1,.054,.1,.054)
      for(let j=0;j<4;j++)fang(white,s*(.44-j*.038),.43,z+.25+j*.26,.072,.22,.075)
    }
    splash(age,z+.65,0x7dffff)
  }
  function vine(age:number,z:number){
    if(age>terrain.vine.seconds)return
    const u=unit(age/terrain.vine.seconds),y=rideHeight('vine',age)+1.12
    const anchor=age<0?0:z,tilt=(u-.5)*1.74
    // The runner catches a hanging liana, swings past its lowest point and lets go.
    for(let i=0;i<26;i++){
      const t=i*.45,b=anchor+t*tilt
      ball(i%2?0x4c7416:0x719f20,.49,y+t,b,.089,.33,.092,Math.atan(tilt))
      if(i%3===1)ball(0x70d123,.49+(i%2?1:-1)*.21,y+t,b,.36,.07,.16,.3,i,-.4)
    }
    if(age<0)halo(0xcaff52,0,.08,0,.75,1,1.4)
  }
  return function draw(h:Obstacle,age:number,offset:number){
    switch(h.kind){
      case 'slip':case 'crack':ice(age,h.kind==='crack');break
      case 'avalanche':avalanche(age,-offset,h.dodged);break
      case 'penguin':penguin(age);break
      case 'meteor':case 'eruption':case 'geyser':volcano(age,h.kind==='meteor',h.kind==='geyser',offset);break
      case 'gorilla':gorilla(age,-offset,h.dodged);break
      case 'banana':peel(age);break
      case 'croc':crocodile(age,offset,h.dodged);break
      case 'vine':vine(age,-offset);break
    }
  }
}
