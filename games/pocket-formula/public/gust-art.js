'use strict'

// Both bursts are reconstructed from the race clock and the two fixed
// contact points. A late viewer sees the same wisps with no particle pool.
const GustArt=(()=>{
  function dust(g,u,land){
    const spread=1-(1-u)**3
    for(let i=0;i<10;i++){
      const a=i*2.4
      const dx=cos(a),dy=sin(a),distance=.3+spread*(1.15+i%4*.32)
      const x=dx*distance+(land?.28:1.22)*spread,y=dy*distance*.66
      const r=(.15+.065*(i%3))*(1+spread)
      g.globalAlpha=(land?.58:.67)*(1-u)**2
      g.fillStyle=i%2?'#f2e3b9':'#ffeeda'
      g.beginPath();g.ellipse(x,y,r*1.43,r,a*.17,0,2*PI);g.fill()
    }
  }
  // Three differently timed curls lean away from the fence.
  function wind(g,u){
    g.lineCap='round'
    for(let i=0;i<3;i++){
      const phase=u*1.28-.13*i
      if(phase<=0||phase>=1)continue
      const x=-1.6+3.2*phase,y=i*.74-.74,k=i===1?.81:.54
      const sign=i===0?-1:1
      g.globalAlpha=.94*min(1,phase*9)*(1-phase**2)
      g.strokeStyle=i===1?'#fffcde':'#c2faff'
      g.lineWidth=(.13-.079*phase)*(i===1?1.35:1)
      g.beginPath();g.moveTo(x-1+phase,y)
      g.quadraticCurveTo(x+.3,y+.19*sign,x+1.36,y)
      g.bezierCurveTo(x+2.46*k+.98,y-.09*sign,x+2.41*k+.86,y-sign*k,x+1.47*k+.79,y-sign*k)
      g.quadraticCurveTo(x+1.1*k+.77,y-sign*k,x+1.21*k+.81,y-sign*k*.66)
      g.stroke()
    }
  }
  function draw(g,cars,me,time,cam){
    for(const c of cars){
      const a=c.walk?.gust
      if(!a)continue
      const land=a.age>=a.air,age=land?a.age-a.air:a.age
      const u=age/(land?.46:.54)
      if(u<0||u>=1)continue
      const s=land?a.endS:a.startS,t=land?a.endT:a.startT
      if(typeof CircuitArt!=='undefined'&&CircuitArt.otherDeck(cam,s))continue
      const p=point(s,t),center=ground(cam,p)
      if(!center||center.k<2)continue
      const {x,y,k}=center
      if(x< -6*k||x>W+6*k||y< -6*k||y>H+6*k)continue
      g.save()
      g.setTransform(D*k,0,0,D*k*cam.cr,D*x,D*y)
      g.rotate(p.a+PI/2+cam.rot);g.scale(-a.side,1)
      dust(g,u,land)
      if(!land)wind(g,u)
      g.restore()
    }
  }
  return {draw}
})()
