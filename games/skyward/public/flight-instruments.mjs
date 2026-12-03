import {basis,orientationOf} from './orientation.mjs';

const DEG=180/Math.PI;
const PITCH_SPACING=2.35;
const finite=(value,fallback=0)=>Number.isFinite(value)?value:fallback;
const clamp=(value,low,high)=>Math.max(low,Math.min(high,value));
const integer=new Intl.NumberFormat('en-US',{maximumFractionDigits:0});
const signed=(value,digits=0)=>`${value<0?'−':value>0?'+':''}${Math.abs(value).toFixed(digits)}`;
let instrumentId=0;

/** Aircraft attitude is independent of the camera and of the flight path.
 * A positive bank here means the pilot's right wing is down; Skyward's legacy
 * Euler roll uses the opposite sign. At vertical flight, bank relative to the
 * horizon has no unique value, so report it as unavailable instead of level.
 */
export function flightInstrumentState(player={},settings={}){
  const pose=player&&typeof player==='object'?player:{};
  const frame=basis(orientationOf(pose));
  const pitch=Math.asin(clamp(frame.forward.y,-1,1))*DEG;
  const bankDefined=Math.hypot(frame.right.y,frame.up.y)>1e-5;
  const bank=bankDefined?-Math.atan2(frame.right.y,frame.up.y)*DEG:0;
  const aviation=settings.units==='aviation';
  // Nose-up flight can still descend in a stall. Never infer V/S from pitch.
  const verticalSpeed=pose.onGround?0:finite(pose.verticalSpeed,finite(pose.vy));
  const altitude=finite(pose.y);
  const pitchRounded=Math.round(pitch),bankRounded=Math.round(Math.abs(bank));
  const verticalValue=aviation?Math.round(verticalSpeed*196.850394/10)*10:Math.round(verticalSpeed*10)/10;
  const direction=verticalValue>0?'CLIMB':verticalValue<0?'DESCENT':'LEVEL';
  const bankText=!bankDefined?'—':bankRounded===0?'0°':bankRounded===180?'180°':`${bank>0?'R':'L'} ${bankRounded}°`;
  const pitchText=signed(pitchRounded)+'°';
  const verticalText=signed(verticalValue,aviation?0:1);
  const altitudeText=integer.format(Math.round(altitude*(aviation?3.28084:1)));
  const bankDescription=bankDefined?bankRounded===0?'wings level':`${bankRounded} degrees ${bank>0?'right':'left'} bank`:'bank undefined during vertical flight';
  return {
    pitchDegrees:pitch,bankDegrees:bank,bankDefined,verticalSpeed,altitude,
    horizonRotation:-bank,pitchOffset:pitch*PITCH_SPACING,
    pitchText,bankText,verticalText,altitudeText,direction,
    verticalUnit:aviation?'FT/MIN':'M/S',altitudeUnit:aviation?'FT':'M',
    description:`Pitch ${Math.abs(pitchRounded)} degrees ${pitchRounded<0?'nose down':pitchRounded>0?'nose up':'level'}, ${bankDescription}. Vertical speed ${verticalText} ${aviation?'feet per minute':'metres per second'}. Altitude ${altitudeText} ${aviation?'feet':'metres'} above mean sea level.`,
  };
}

function dialMarkup(id){
  let ladder='';
  for(let angle=-80;angle<=80;angle+=5){
    if(!angle)continue;
    const y=-angle*PITCH_SPACING,major=angle%10===0,edge=major?30:20;
    ladder+=`<g transform="translate(0 ${y})" class="attitude-pitch-mark${angle<0?' attitude-pitch-negative':''}"><path d="M-${edge} 0H-8 M8 0H${edge}"/>${major?`<text x="-${edge+6}" y="3" text-anchor="end">${angle}</text><text x="${edge+6}" y="3">${angle}</text>`:''}</g>`;
  }
  let bankTicks='';
  for(const angle of[-90,-60,-45,-30,-20,-10,0,10,20,30,45,60,90]){
    const major=angle%30===0;
    bankTicks+=`<path transform="rotate(${angle})" d="M0 -${major?66:69}V-74"/>`;
  }
  return `<div class="attitude-dial"><svg viewBox="-80 -80 160 160" aria-hidden="true" focusable="false">
    <defs><clipPath id="${id}"><circle r="59"/></clipPath></defs>
    <circle r="61" class="attitude-rim"/>
    <g clip-path="url(#${id})"><g data-attitude="bank"><g data-attitude="pitch">
      <path d="M-400-500H400V0H-400Z" class="attitude-sky"/><path d="M-400 0H400V500H-400Z" class="attitude-ground"/>
      <path d="M-400 0H400" class="attitude-horizon"/>
      <g data-attitude="ladder" class="attitude-pitch-ladder">${ladder}</g>
    </g></g></g>
    <g class="attitude-bank-scale">${bankTicks}</g>
    <path data-attitude="bank-pointer" d="M0-62L-4-69H4Z" class="attitude-bank-pointer"/>
    <path d="M-43 0H-18L-12 6 M43 0H18L12 6 M-5 0H5 M0-3V3" class="attitude-aircraft"/>
    <text y="48" text-anchor="middle" data-attitude="pole" class="attitude-pole" visibility="hidden">VERTICAL</text>
  </svg></div>`;
}

function readout(key,label,unit=''){
  return `<div class="attitude-readout attitude-${key}"><span class="attitude-label">${label}</span><strong data-attitude="${key}">0</strong>${unit?`<small data-attitude="${key}-unit">${unit}</small>`:''}</div>`;
}

/** Static SVG is created once. Presentation frames only update its transform
 * and changed readouts; this class owns neither a timer nor simulation state.
 */
export class FlightInstruments{
  constructor(container){
    this.container=container;
    if(!container)return;
    container.classList.add('attitude-display');
    container.setAttribute('role','img');
    container.innerHTML=dialMarkup(`skyward-attitude-${++instrumentId}`)+`<div class="attitude-readouts">${readout('pitch-value','PITCH')}${readout('bank-value','BANK')}${readout('vertical-value','V/S','M/S')}${readout('altitude-value','ALT MSL','M')}</div>`;
    this.nodes=Object.fromEntries(['bank','pitch','ladder','bank-pointer','pole','pitch-value','bank-value','vertical-value','vertical-value-unit','altitude-value','altitude-value-unit'].map(key=>[key,container.querySelector(`[data-attitude="${key}"]`)]));
    this.previous={};
  }

  update(player,settings={},options={}){
    const container=this.container;
    if(!container)return;
    const attitude=settings.showAttitude!==false,vertical=settings.showVerticalSpeed!==false;
    const visible=options.visible!==false&&!!player&&(attitude||vertical)&&options.camera!=='gunner';
    container.hidden=!visible;
    if(!visible)return;
    this.attribute(container,'data-attitude-visible',String(attitude));
    this.attribute(container,'data-vertical-visible',String(vertical));
    this.attribute(container,'data-camera',options.camera||'chase');
    const scale=clamp(finite(settings.instrumentScale,100),80,140)/100;
    const opacity=clamp(finite(settings.instrumentOpacity,90),40,100)/100;
    if(scale!==this.previous.scale){container.style.setProperty('--attitude-scale',scale);this.previous.scale=scale;}
    if(opacity!==this.previous.opacity){container.style.setProperty('--attitude-opacity',opacity);this.previous.opacity=opacity;}
    const state=flightInstrumentState(player,settings),nodes=this.nodes;
    if(attitude){
      this.attribute(nodes.bank,'transform',`rotate(${state.horizonRotation.toFixed(2)})`);
      this.attribute(nodes.pitch,'transform',`translate(0 ${state.pitchOffset.toFixed(2)})`);
      this.attribute(nodes['bank-pointer'],'transform',`rotate(${state.bankDegrees.toFixed(2)})`);
      this.attribute(nodes['bank-pointer'],'visibility',state.bankDefined?'visible':'hidden');
      this.attribute(nodes.ladder,'visibility',settings.showPitchLadder===false?'hidden':'visible');
      this.attribute(nodes.pole,'visibility',state.bankDefined?'hidden':'visible');
      this.text(nodes['pitch-value'],state.pitchText);
      this.text(nodes['bank-value'],state.bankText);
    }
    if(vertical){
      this.text(nodes['vertical-value'],state.verticalText);
      this.text(nodes['vertical-value-unit'],state.verticalUnit);
      this.text(nodes['altitude-value'],state.altitudeText);
      this.text(nodes['altitude-value-unit'],state.altitudeUnit);
      this.attribute(nodes['vertical-value'],'data-trend',state.direction.toLowerCase());
    }
    this.attribute(container,'aria-label',state.description);
    return state;
  }

  text(node,value){if(node&&node.textContent!==value)node.textContent=value;}
  attribute(node,name,value){if(node&&node.getAttribute(name)!==value)node.setAttribute(name,value);}
}
