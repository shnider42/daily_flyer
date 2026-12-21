'use strict'

function installRaceViewport(){
  const root=$('gameRoot'),hud=$('hud'),pads=$('pads')
  const active={capture:true,passive:false}
  const prevent=e=>{if(!(window.visualViewport?.scale>1.01)&&e.cancelable)e.preventDefault()}

  // Driving uses pointer events, so Safari's tap/scroll defaults can be
  // canceled on every pedal tap, even when the other thumb is held down.
  // Leave native clicks on the menus and pause/sound buttons alone.
  function drivingTouch(e){
    if(hud.hidden||e.target.closest?.('#overlay')&&!pads.contains(e.target))return
    if(!pads.contains(e.target)&&e.target.closest?.('button,a,input,select,textarea,[contenteditable]'))return
    prevent(e)
  }
  for(const type of ['touchstart','touchmove','touchend','dblclick']){
    root.addEventListener(type,drivingTouch,active)
  }
  for(const type of ['gesturestart','gesturechange','gestureend']){
    window.addEventListener(type,e=>{if(!hud.hidden)prevent(e)},active)
  }

  // WebKit can still change the visual viewport (including while restoring
  // a tab). Keep both the HUD and track in the same unzoomed coordinate
  // system. Pure panning must not reallocate the canvas.
  const viewport=window.visualViewport
  if(!viewport){
    window.addEventListener('resize',sizeScreen)
    sizeScreen()
    return
  }
  let width=0,height=0,dpr=0
  function fit(){
    const {scale,offsetLeft:x,offsetTop:y}=viewport
    const w=Math.round(viewport.width*scale),h=Math.round(viewport.height*scale)
    if(!(w>0&&h>0&&scale>0))return
    root.style.transform=scale===1&&!x&&!y?'':'translate('+x+'px,'+y+'px) scale('+1/scale+')'
    if(w===width&&h===height&&dpr===window.devicePixelRatio)return
    width=w;height=h;dpr=window.devicePixelRatio
    root.style.width=w+'px'
    root.style.height=h+'px'
    sizeScreen()
  }
  viewport.addEventListener('resize',fit)
  viewport.addEventListener('scroll',fit)
  window.addEventListener('resize',fit)
  window.addEventListener('pageshow',fit)
  fit()
  if(!width)sizeScreen()
}
