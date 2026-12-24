import {btn,options,panel,yardage,$} from './ui.js'
import {stockDistance} from './swing.js'

export const deadFill=n=>100*(n-7)/21
const coord=n=>(50+44*n).toFixed(2)
function plot(deadZone,compact=false){
  return `<svg viewBox="0 0 100 100" class="stickPlot" aria-label="Right stick path">
    <circle cx="50" cy="50" r="47" fill="#092c24" stroke="#537169"/>
    <path d="M7 50H93 M50 6V94" stroke="#c2ddce" opacity=".42" stroke-dasharray="3 4"/>
    <path d="M46 13L50 7L54 13 M44 26H56" stroke="#dffc83" stroke-width="2.5"/>
    <circle class="dead" cx="50" cy="50" r="${44*deadZone/100}" stroke="#84a999" fill="#ffffff0a"/>
    <polyline class="pull" stroke="#ffbd64" stroke-width="${compact?5:3}"/>
    <polyline class="push" stroke="#ddff78" stroke-width="${compact?5:3}"/>
    <circle class="thumb" cx="50" cy="50" r="${compact?4:5}" fill="white" stroke="#1c5137" stroke-width="1"/>
  </svg>`
}
export function drawPath(node,point,back=[],down=[]){
  const path=leg=>leg.map(p=>coord(p.x)+','+coord(p.y)).join(' ')
  node.querySelector('.pull').setAttribute('points',path(back))
  node.querySelector('.push').setAttribute('points',path(down))
  const thumb=node.querySelector('.thumb')
  thumb.setAttribute('cx',coord(point.x));thumb.setAttribute('cy',coord(point.y))
}
export function controller(p){
  panel('Controller',options('Right-stick swing','stick',['Off','On'],+p.stick)+
    '<div id="padMonitor">'+plot(p.deadZone)+'<div><b id="controllerStatus">Checking controller</b><p>Pull down to set power. Push straight up past the green line to hit. Let go at center to reset.</p></div></div>'+
    options('Path tolerance','tolerance',['Relaxed','Standard','Tour'],p.tolerance)+
    '<div class="trim"><label for="deadZone">Stick dead zone</label><b id="deadValue">'+p.deadZone+'%</b></div>'+
    '<input id="deadZone" type="range" step="1" min="7" max="28" value="'+p.deadZone+'" style="--val:'+deadFill(p.deadZone)+'%">'+
    '<p class="helper">Raise this if the stick drifts while resting. Try it above without taking a shot.</p>'+
    '<div class="bindingList">'+[['Left stick','Aim and set mark'],['LT','Fine control'],['RT + full pull','Up to 106% power'],['A',['2-click','3-click','One tap'][p.swing]+' swing'],['B','Cancel or back'],['LB / RB','Change club'],['X / Y','Shape / Camera'],['D-pad','Navigate menus'],['Start','Pause']].map(([key,label])=>'<div><b>'+key+'</b><span>'+label+'</span></div>').join('')+'</div>'+
    btn('settings','Done','primary'),false,'settings')
}
export function monitor(pad){
  const node=$('padMonitor')
  if(!node)return
  const good=pad?.axes?.length>=4
  const status=good?'Controller connected':pad?'Right stick unavailable':'Press a controller button'
  if($('controllerStatus').textContent!==status)$('controllerStatus').textContent=status
  const point={x:good?pad.axes[2]:0,y:good?pad.axes[3]:0}
  if(node.dataset.last===point.x+','+point.y)return
  node.dataset.last=point.x+','+point.y
  drawPath(node,point)
}
export function beginStick(p,mark){
  $('hud').className='stick'
  $('pause').innerHTML='×'
  $('pause').setAttribute('aria-label','Cancel swing')
  $('shot').innerHTML='<div class="stickPanel">'+plot(p.deadZone)+
    '<div><small id="rsPrompt">Backswing</small><div class="rsRead"><b id="rsPower"></b><span id="rsCarry"></span></div>'+
    '<div class="rsTrack"><div id="rsFill"></div><i style="left:'+mark*100+'%"></i></div>'+
    '<div class="rsHint"><span>↑ Swing</span><span>B Cancel</span></div></div></div>'
}
export function moveStick(state,s){
  drawPath($('shot'),state.point,state.back,state.down)
  $('rsPrompt').textContent=state.returning?'Through impact':s.club===13?'Putt · backswing':'Backswing'
  const pct=Math.round(state.power*100)
  $('rsPower').textContent=pct+'%'
  $('rsCarry').textContent=yardage(s,stockDistance(s))
  $('rsFill').style.width=Math.min(100,pct)+'%'
  $('rsFill').classList.toggle('boost',state.power>1)
}
export function stickResult(contact,zone){
  if(contact?.kind!=='stick')return
  const title=document.querySelector('.report h3')
  title.insertAdjacentHTML('afterbegin',plot(zone,true))
  drawPath(title,contact.down.at(-1),contact.back,contact.down)
  title.classList.add('pathTitle')
}
