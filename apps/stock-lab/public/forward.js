/* Forward records are issued on the publisher, never from the viewer's clock,
   displayed ticker, CSVs, or paper portfolio. Store prices before rounding for UI. */
(() => {
  'use strict';
  const horizons=[1,5,21,63];
  const model='trend-126-v1';
  const calendar=globalThis.MarketCalendar;
  const check=(ok,message)=>{if(!ok)throw Error(message)};
  const positive=value=>Number.isFinite(value)&&value>0;

  function validate(snapshot,now){
    const {dates,stocks}=snapshot;
    check(dates.length>=127 && dates.at(-1)<=calendar.latestClose(now),'History incomplete or future close supplied');
    for(let i=0;i<dates.length;i++){
      check(calendar.isSession(dates[i])&&(!i||calendar.offset(dates[i-1],1)===dates[i]),'Missing or invalid session at '+dates[i]);
    }
    check(stocks.length && new Set(stocks.map(t=>t.symbol)).size===stocks.length,'Missing or duplicate tickers');
    for(const s of stocks){
      check(/^[A-Z][A-Z0-9.-]{0,9}$/.test(s.symbol)&&s.prices.length===dates.length&&s.prices.every(positive),'Invalid history for '+s.symbol);
    }
  }

  function advance(previous,snapshot,now=new Date(),allowLag=false){
    validate(snapshot,now);
    check(previous.version===1 && Array.isArray(previous.batches),'Unknown forecast archive');
    const book=structuredClone(previous);
    const {dates,stocks}=snapshot,origin=dates.at(-1);
    const lookup=new Map(stocks.map(s=>[s.symbol,s.prices]));
    const issueTime=now.toISOString();
    const index=new Map(dates.map((day,i)=>[day,i]));
    const seen=new Set();
    // Resolve an existing record only at the predeclared target session.
    // A revised entry price can indicate a split. Stop instead of silently
    // treating a change of price basis as an investment return.
    for(const b of book.batches){
      check(!seen.has(b.origin) && calendar.isSession(b.origin),'Duplicate or unavailable origin');
      seen.add(b.origin);
      const through=b.through||b.origin;
      check(index.has(through) && (through===b.origin||calendar.offset(through,1)===b.origin),'Invalid input date');
      const stamp=Date.parse(b.issuedAt);
      check(stamp>=calendar.closeTime(b.origin).getTime() &&
        stamp<calendar.openTime(calendar.offset(b.origin,1)).getTime() && stamp<=now.getTime(),'Invalid issue time');
      for(const point of b.points){
        check(horizons.includes(point.h) && point.target===calendar.offset(b.origin,point.h),'Invalid forecast horizon');
        if(point.result)continue;
        const actual={};
        for(const [symbol,range] of Object.entries(point.predictions)){
          const series=lookup.get(symbol);
          check(series?.[index.get(through)]===range.close,'Check source revision for '+symbol+' on '+b.origin);
          if(point.target<=origin)actual[symbol]=series[index.get(point.target)];
        }
        if(point.target<=origin){
          check(Object.values(actual).every(positive)&&Object.keys(actual).length,'Missing outcome price');
          point.result={recordedAt:issueTime,actual};
        }
      }
    }
    // Missing a run never causes hindsight forecasts for skipped sessions.
    const asOf=calendar.latestClose(now);
    const lag=origin===asOf?0:1;
    // Only the final morning attempt can use one-session-old inputs. The
    // target is still in the future, and the extra step is explicit.
    const eligible=!lag || (allowLag && calendar.offset(origin,1)===asOf);
    if(!seen.has(asOf) && eligible && now<calendar.openTime(calendar.offset(asOf,1))){
      const points=horizons.map(h=>{
        const target=calendar.offset(asOf,h),predictions={};
        for(const s of stocks){
          const end=StockModel.forecast(s.prices,h,'trend',lag).at(-1);
          predictions[s.symbol]={close:s.prices.at(-1),...end};
        }
        return {h,target,predictions};
      });
      book.batches.push({origin:asOf,...(lag?{through:origin}:{}),issuedAt:issueTime,model,points});
    }
    return book;
  }

  function rows(book,h,symbols){
    const out=[];
    for(const b of book.batches){
      for(const p of b.points){
        if(h && p.h!==h)continue;
        for(const [symbol,forecast] of Object.entries(p.predictions)){
          if(symbols&&!symbols.includes(symbol))continue;
          const r={symbol,h:p.h,origin:b.origin,through:b.through||b.origin,target:p.target,issuedAt:b.issuedAt,model:b.model,...forecast};
          if(p.result){
            const actual=p.result.actual[symbol];
            check(positive(actual),'Missing scored price');
            Object.assign(r,{actual,recordedAt:p.result.recordedAt,hit:actual>=r.low&&actual<=r.high,
              error:Math.abs(r.mid-actual)/actual,flatError:Math.abs(r.close-actual)/actual});
          }
          out.push(r);
        }
      }
    }
    return out;
  }

  function summarize(list){
    const done=list.filter(r=>r.actual!==undefined),count=done.length;
    const mean=field=>count?done.reduce((total,r)=>total+Number(r[field]),0)/count:null;
    return {count,pending:list.length-count,coverage:mean('hit'),error:mean('error'),flatError:mean('flatError')};
  }
  globalThis.Forward=Object.freeze({advance,rows,summarize});
})();
