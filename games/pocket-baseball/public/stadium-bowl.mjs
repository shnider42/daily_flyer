/**
 * Late-era Shea's circular grandstand, centered forward of home plate.
 * The four seating levels share one bowl, with staggered ends facing the open
 * outfield. Dimensions are a playable art interpretation of Mets seating plans
 * and aerial photos, not an architectural survey. World units are metres.
 * References: metsheritage.com/item/birdseye-view-of-gameday-at-shea/ and
 * the New York Mets' 1976 media-guide seating plan, page 68.
 */
export const SHEA_BOWL = Object.freeze({
  centerZ: 49,
  sections: 32,
  levels: Object.freeze([
    Object.freeze({ id:'field', startAngle:1.30, innerRadius:76, outerRadius:98,
      frontY:1.8, backY:11.0, rows:14, color:'#e58c31' }),
    Object.freeze({ id:'loge', startAngle:1.10, innerRadius:91, outerRadius:111,
      frontY:13.0, backY:21.0, rows:12, color:'#377fac' }),
    Object.freeze({ id:'mezzanine', startAngle:1.02, innerRadius:98, outerRadius:115,
      frontY:23.0, backY:30.0, rows:10, color:'#4e946c' }),
    Object.freeze({ id:'upper', startAngle:.94, innerRadius:106, outerRadius:132,
      frontY:32.0, backY:49.0, rows:20, color:'#d85a4b' }),
  ]),
});

export function sheaBowlPoint(angle, radius, y) {
  return { x:Math.sin(angle)*radius, y, z:SHEA_BOWL.centerZ+Math.cos(angle)*radius };
}

/** Shared seating positions keep spectators on the actual decks in both pictures. */
export function sheaSpectator(index) {
  const level=SHEA_BOWL.levels[index%SHEA_BOWL.levels.length];
  const row=(Math.floor(index/4)*11)%level.rows;
  const fraction=(row+.5)/level.rows;
  const angle=level.startAngle+.025+(index*.61803398875%1)*(Math.PI*2-level.startAngle*2-.05);
  const radius=level.innerRadius+(level.outerRadius-level.innerRadius)*fraction;
  return {...sheaBowlPoint(angle,radius,level.frontY+(level.backY-level.frontY)*fraction+.42),angle,level:level.id,seatColor:level.color};
}

/** An elevated view through the open end reveals the bowl instead of its back wall. */
export function sheaOverview(time=0, portrait=false) {
  const sway=Math.sin(time*.025)*5;
  return { eye:portrait?{x:280+sway,y:240,z:390}:{x:168+sway,y:126,z:196},
    look:{x:0,y:11,z:39}, fov:portrait?58:50 };
}
