import { channels, metrics, totals } from './account.mjs';
import { dateText, esc, icon, money } from './ui.mjs';

export const dashboardKey = 'dfe.mayhemmanaged.dashboard.v1';
export const chartNames = {
  trend: 'Performance over time',
  channels: 'Channel comparison',
  coverage: 'Evidence by persona'
};
const chartIds = Object.keys(chartNames);
const metricNames = {spend:'Ad spend', revenue:'Revenue', leads:'Leads', sales:'Sales'};
const series = {money:['spend','revenue'], outcomes:['leads','sales']};
const palettes = {field:'Sage & gold', coast:'Blue & coral'};
const compact = new Intl.NumberFormat('en-US', {notation:'compact', maximumFractionDigits:1});

export function preferences(value) {
  const source = value && typeof value === 'object' ? value : {};
  const validIds = ids => Array.isArray(ids) ? ids.filter(id => chartIds.includes(id)) : [];
  return {
    order: [...new Set([...validIds(source.order), ...chartIds])],
    hidden: [...new Set(validIds(source.hidden))],
    period: [0,7,30,90].includes(source.period) ? source.period : 30,
    pair: Object.hasOwn(series,source.pair) ? source.pair : 'money',
    interval: ['day','week','month'].includes(source.interval) ? source.interval : 'day',
    channelMetric: metrics.includes(source.channelMetric) ? source.channelMetric : 'spend',
    palette: Object.hasOwn(palettes,source.palette) ? source.palette : 'field'
  };
}

export function readPreferences() {
  try { return preferences(JSON.parse(localStorage.getItem(dashboardKey))); }
  catch { return preferences(); }
}

function bucketStart(date, interval) {
  if (interval === 'day') return date;
  if (interval === 'month') return date.slice(0,7) + '-01';
  const monday = new Date(date + 'T12:00:00Z');
  monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay()+6)%7);
  return monday.toISOString().slice(0,10);
}

export function trendBuckets(rows, interval) {
  const groups = new Map();
  for (const row of rows) {
    const key = bucketStart(row.date,interval);
    if (!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(row);
  }
  return [...groups].sort(([a],[b]) => a.localeCompare(b)).map(([date,entries]) =>
    ({date, count:entries.length, metrics:totals(entries)}));
}

export function channelGroups(account, rows, metric) {
  const byCampaign = new Map(account.records.filter(r => r.kind === 'campaign').map(r => [r.id,r.channel]));
  const grouped = new Map(channels.map(channel => [channel,[]]));
  for (const row of rows) grouped.get(byCampaign.get(row.campaign))?.push(row);
  return [...grouped].filter(([,entries]) => entries.length).map(([channel,entries]) =>
    ({channel, entries:entries.length, ...totals(entries)[metric]}))
    .sort((a,b) => (b.value ?? -1) - (a.value ?? -1));
}

function formatValue(key, value) {
  if (value === null) return 'Unknown';
  return ['spend','revenue'].includes(key) ? money(value) : value.toLocaleString('en-US');
}

function readableDate(day, interval, withYear) {
  if (interval === 'month') return dateText(day,{month:'short',year:'numeric'});
  const options = {month:'short',day:'numeric'};
  if (withYear) options.year = 'numeric';
  return dateText(day,options);
}

function frame(title, subtitle, body, id) {
  return '<section class="panel plot-panel plot-'+id+'"><header><h3>'+esc(title)+
    '</h3><p>'+esc(subtitle)+'</p></header>'+body+'</section>';
}
const noResults = '<p class="plot-empty">No campaign results in this period. <a href="#campaigns">Open campaign ledger</a></p>';

function axisLimit(value) {
  if (value <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  return ([1,2,2.5,4,5,8,10].find(v => v >= value / power) || 10) * power;
}

function renderPlot(buckets, keys, interval, maxValue) {
  const left=52, right=484, top=10, baseline=128;
  const step=(right-left)/buckets.length, barWidth=Math.min(27,step*.32);
  const dollars=keys[0]==='spend'?'$':'';
  const y = v => baseline-(baseline-top)*v/maxValue;
  const ticks = [0,maxValue/2,maxValue].filter(v => dollars || Number.isInteger(v));
  const grid = ticks.map(v => '<line class="plot-gridline" x1="'+left+'" x2="'+right+'" y1="'+y(v)+'" y2="'+y(v)+'"/>'+
    '<text x="'+(left-7)+'" y="'+(y(v)+4)+'" text-anchor="end">'+dollars+(v>0 && v<1?v.toLocaleString('en-US',{maximumSignificantDigits:2}):compact.format(v))+'</text>').join('');
  const stride = Math.ceil(buckets.length/4);
  const years = new Set(buckets.map(b => b.date.slice(0,4)));
  const bars = buckets.map((bucket,i) => {
    const center = left+(i+.5)*step;
    const marks = keys.map((k,j) => {
      const item=bucket.metrics[k], value=item.value;
      if (value===null) return '';
      const x=center+(j===0?-barWidth-1:1);
      const label=readableDate(bucket.date,interval,true)+' · '+metricNames[k]+' '+formatValue(k,value)+(item.count<bucket.count?' (partial)':'');
      const title='<title>'+esc(label)+'</title>';
      if (value===0) return '<line class="plot-zero s'+j+'" x1="'+x+'" x2="'+(x+barWidth)+'" y1="'+baseline+'" y2="'+baseline+'">'+title+'</line>';
      return '<rect class="plot-mark s'+j+'" x="'+x+'" y="'+y(value)+'" width="'+barWidth+'" height="'+(baseline-y(value))+'" rx="2">'+title+'</rect>';
    }).join('');
    const showDate=i===0 || i===buckets.length-1 || (i%stride===0 && buckets.length-1-i>=stride);
    const tick=showDate?'<text x="'+center+'" y="148" text-anchor="middle">'+esc(readableDate(bucket.date,interval,years.size>1))+'</text>':'';
    return marks+tick;
  }).join('');
  return '<svg class="trendplot" viewBox="0 0 500 160" role="img" aria-label="'+esc(keys.map(k=>metricNames[k]).join(' and ')+' by reporting '+interval+'. Exact amounts in View chart data.')+'">'+grid+bars+'</svg>';
}

function timeline(rows,prefs) {
  const keys=series[prefs.pair], interval=prefs.interval;
  const buckets=trendBuckets(rows,interval), shown=buckets.slice(-12);
  const heading=chartNames.trend;
  if (!shown.length) return frame(heading,'Reported campaign results',noResults,'trend');
  const values=shown.flatMap(b=>keys.map(k=>b.metrics[k].value)).filter(v=>v!==null);
  const terms={day:'days',week:'weeks (Mon–Sun)',month:'months'}[interval];
  const caption=buckets.length>shown.length?'Latest 12 of '+buckets.length+' reported '+terms:'Reported '+terms+' only';
  const tableRows=shown.map(b=>'<tr><th scope="row">'+esc(readableDate(b.date,interval,true))+'</th>'+keys.map(k=>{
    const {value,count}=b.metrics[k];
    return '<td>'+esc(formatValue(k,value))+(count && count<b.count?' <small>(partial)</small>':'')+'</td>';
  }).join('')+'</tr>').join('');
  const table='<details class="plot-data"><summary>View chart data</summary><div class="scrolltable"><table class="datatable"><thead><tr><th>'+
    (interval==='week'?'Week of':interval==='month'?'Month':'Date')+'</th>'+keys.map(k=>'<th>'+metricNames[k]+'</th>').join('')+
    '</tr></thead><tbody>'+tableRows+'</tbody></table></div></details>';
  if (!values.length) return frame(heading,caption,'<p class="plot-empty">These entries have no reported '+keys.map(k=>metricNames[k].toLowerCase()).join(' or ')+'.</p>'+table,'trend');
  const legend='<div class="plot-legend">'+keys.map((k,i)=>'<span><i class="s'+i+'"></i>'+metricNames[k]+'</span>').join('')+'</div>';
  return frame(heading,caption,legend+renderPlot(shown,keys,interval,axisLimit(Math.max(...values)))+table,'trend');
}

function comparison(account,rows,prefs) {
  const key=prefs.channelMetric, items=channelGroups(account,rows,key);
  const total=items.reduce((n,item)=>n+(item.value??0),0);
  const body=items.map(item=>{
    const share=total>0 && item.value!==null ? item.value/total*100 : null;
    const detail=[share!==null?Math.round(share)+'% of reported total':'', item.count+' of '+item.entries+' entries reported'].filter(Boolean).join(' · ');
    return '<div class="channel-stat"><div><b>'+esc(item.channel)+'</b><strong>'+esc(formatValue(key,item.value))+'</strong></div>'+
      '<div class="channel-meter" aria-hidden="true"><i style="width:'+(share??0)+'%"></i></div><small>'+detail+'</small></div>';
  }).join('');
  return frame(metricNames[key]+' by channel','Share of the reported total',items.length?'<div class="channel-bars">'+body+'</div>':noResults,'channels');
}

function personaChart(account,audit) {
  const counts=new Map(account.personas.map(p=>[p.id,{reviewed:0,linked:0,gap:0}]));
  for (const cell of audit.cells) counts.get(cell.persona.id)[cell.state]++;
  const lines=account.personas.map(p=>{
    const stat=counts.get(p.id), total=stat.reviewed+stat.linked+stat.gap;
    const parts=Object.entries(stat).filter(([,n])=>n>0).map(([state,n])=>'<i class="'+state+'" style="width:'+100*n/total+'%"></i>').join('');
    return '<div class="coverage-stat"><b>'+esc(p.name)+'</b><div class="coverage-strip" aria-hidden="true">'+parts+'</div>'+
      '<small>'+stat.reviewed+' reviewed · '+stat.linked+' linked · '+stat.gap+' gaps</small></div>';
  }).join('');
  const body=lines?'<div class="persona-plots">'+lines+'</div><a class="plot-audit-link" href="#audit">Open persona audit '+icon('arrow',14)+'</a>':
    '<p class="plot-empty">Add a customer persona to see audit coverage. <a href="#audit">Open persona audit</a></p>';
  return frame(chartNames.coverage,'Current status across all five audit checks',body,'coverage');
}

export function dashboardCharts(account,rows,audit,prefs) {
  const visible=prefs.order.filter(k=>!prefs.hidden.includes(k));
  if (!visible.length) return '';
  const chart={trend:()=>timeline(rows,prefs),channels:()=>comparison(account,rows,prefs),coverage:()=>personaChart(account,audit)};
  return '<div class="dashboard-plots palette-'+prefs.palette+'">'+visible.map(k=>chart[k]()).join('')+'</div>';
}

export function chartSettings(prefs) {
  const field=(label,name,choices,selected)=>'<label class="field"><span>'+label+'</span><select name="'+name+'">'+choices.map(([v,l])=>
    '<option value="'+v+'" '+(v===selected?'selected':'')+'>'+esc(l)+'</option>').join('')+'</select></label>';
  const rows=prefs.order.map((id,i)=>'<li data-widget="'+id+'"><label><input type="checkbox" name="visible" value="'+id+'" '+
    (prefs.hidden.includes(id)?'':'checked')+'>'+chartNames[id]+'</label><div>'+
    [['up','Move up',i===0],['down','Move down',i===prefs.order.length-1]].map(([dir,label,disabled])=>
      '<button class="iconbtn move-'+dir+'" type="button" data-action="move-chart" data-direction="'+dir+'" aria-label="'+label+' '+chartNames[id]+'" '+(disabled?'disabled':'')+'>'+icon('down',15)+'</button>').join('')+'</div></li>').join('');
  return '<form id="chart-settings"><fieldset class="chart-visibility"><legend>Visible charts and display order</legend><ol>'+rows+'</ol></fieldset>'+
    '<div class="fieldgrid">'+field('Trend measures','pair',[['money','Ad spend and revenue'],['outcomes','Leads and sales']],prefs.pair)+
    field('Group results by','interval',[['day','Reporting day'],['week','Week starting Monday'],['month','Month']],prefs.interval)+'</div>'+
    '<div class="fieldgrid">'+field('Channel comparison','channelMetric',metrics.map(k=>[k,metricNames[k]]),prefs.channelMetric)+
    field('Chart colors','palette',Object.entries(palettes),prefs.palette)+'</div>'+
    '<div class="formfoot"><button class="textbtn chart-reset" type="button" data-action="chart-defaults">Restore defaults</button>'+
    '<button class="btn" type="button" data-action="close">Cancel</button><button class="btn primary" type="submit">Save dashboard</button></div></form>';
}
