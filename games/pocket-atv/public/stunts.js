// Clockwise from up. The last number controls how much a clean landing pays.
export const banks=[
  [['heel','Heel Clicker',205],['barhop','Bar Hop',240],['split','Split X',200],['seat','Seat Grab',230],
   ['lazy','Lazy Boy',220],['scissors','Scissors',270],['nac','Nac Nac',175],['kneel','Bar Kneel',255]],
  [['heart','Heart Attack',340],['cordova','Cordova',325],['airwalk','Air Walk',280],['wrap','Saran Wrap',310],
   ['tail','Tail Grab',230],['superman','Superman',240],['cancan','Double Can Can',290],['cliff','Cliff Hanger',360]]
]
export const moves=[['nohands','No hands',120],...banks.flat()]
export const titles=Object.fromEntries(moves.map(([id,title])=>[id,title]))
export const stuntBits=Object.fromEntries(moves.map(([id],i)=>[id,1<<i]))
export function stunt(c){
  if(!c.trick1&&!c.trick2)return ''
  const x=c.stickX??c.steer??0,y=c.lean||0
  if(Math.hypot(x,y)<.37)return ''
  const dir=(8+Math.round(Math.atan2(x,y)*4/Math.PI))%8
  return banks[c.trick1?0:1][dir][0]
}
