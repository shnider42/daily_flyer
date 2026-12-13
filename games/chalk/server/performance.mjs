// Bounded, aggregate timing only: no player, room or world details are exposed.
export class ServerPerformance {
  constructor({hz=30,capacity=120,windowMs=5000}={}) {
    this.hz=hz;this.capacity=capacity;this.windowMs=windowMs;this.steps=[];
  }
  record(workMs,at) {
    if(!Number.isFinite(workMs)||workMs<0||!Number.isFinite(at))return;
    this.steps.push({workMs,at});
    if(this.steps.length>this.capacity)this.steps.splice(0,this.steps.length-this.capacity);
  }
  sample(at,backlogMs=0) {
    const recent=this.steps.filter(step=>step.at<=at&&at-step.at<=this.windowMs);
    const values=recent.map(step=>step.workMs).sort((a,b)=>a-b),count=values.length;
    const budgetMs=1000/this.hz,round=value=>Math.round(value*100)/100;
    const elapsed=count>1?recent.at(-1).at-recent[0].at:0;
    return {samples:count,budgetMs:round(budgetMs),
      tickMeanMs:count?round(values.reduce((a,b)=>a+b,0)/count):0,
      tickP95Ms:count?round(values[Math.ceil(count*.95)-1]):0,
      observedHz:elapsed>=1000?round((count-1)*1000/elapsed):null,
      overBudgetPercent:count?round(values.filter(value=>value>budgetMs).length/count*100):0,
      backlogMs:round(Number.isFinite(backlogMs)?Math.max(0,backlogMs):0)};
  }
}
