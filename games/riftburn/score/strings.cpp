#include <algorithm>
#include <cmath>
#include <random>
// Free vibration of picked strings. Stiff string partials and pickup position modeled
// separately for each performance. Continuous pitch trajectory for bends, vibrato and slides.
extern "C" void pluck(float *result, int n, double sr, double f, int seed, int mode, double bend, double slide){
  std::mt19937 rng(seed);
  std::uniform_real_distribution<double> dist(-1,1);
  auto R=[&]{return dist(rng);};
  bool bass=mode==3, lead=mode==2, chug=mode==1;
  double pick=0.155+0.048*R(), pickup=(bass?.135:lead?.117:.072)+.006*R();
  double stiffness=(lead?1.14e-4:bass?4.1e-5:5.8e-5)*(1+.18*R());
  int harmonics=std::min(95,(int)(12800/f));
  double duration=n/sr;
  double pitch=(chug?.024:.014)+.006*R();
  double vib=(lead?.0148:.0008)*(1+.3*R());
  double vrate=2*M_PI*(5.39+.74*R());
  double vm=lead?.095:.45;
  double delay=(lead?.092:.4);
  // Per-sample phase for the pick attack + bends 
  double tau[201000]; if(n>201000) return;
  double accum=0;
  for(int i=0;i<n;i++){
    double t=i/sr;
    double pos=std::clamp((t-.055)/.17,0.,1.);
    double vibrato=std::clamp((t-delay)/vm,0.,1.)*vib*std::sin(t*vrate);
    double factor=pitch*exp(-t*(chug?32:25))+vibrato;
    if(bend) factor+=(pow(2.,bend/12)-1)*pos*pos*(3-2*pos);
    if(slide) factor+=(pow(2.,slide/12)-1)*pow(std::max(0.,1-t/.086),2.);
    accum+=factor;
    tau[i]=accum;
  }
  for(int j=1; j<=harmonics; j++){
    double fh=f*j*sqrt((1+stiffness*j*j)/(1+stiffness));
    double w=2*M_PI*fh/sr;
    double amp=sin(M_PI*pick*j)*sin(M_PI*pickup*j)/j;
    amp*=exp(-fh/6500.)*(1+.19*R());
    amp*=sin(.025*j)/(.025*j);
    if(j==1) amp*=1.85;
    if(chug && j>3) amp*=.74;
    double damp=(chug?(11.3+5.*R()):lead?.61:bass?1.:1.78)
      + (chug?14.:3.7)*pow(fh/1500.,1.15)+ (chug?j*.95:.066*j);
    double phi=R()*.14;
    // fractional modulation approximated in blocks of 24 samples.
    for(int k=0;k<n;k+=24){
      if(amp<.00002 && amp>-.00002)break;
      int next=std::min(k+24,n);
      double a=(k+tau[k])*w+phi;
      double dw=w*(1+(tau[next-1]-tau[k])/(next-k));
      double u=amp*cos(a),v=amp*sin(a);
      double c=cos(dw),s=sin(dw);
      for(int i=k;i<next;i++){
        result[i]+=v;
        double z=u*c-v*s; v=u*s+v*c;u=z;
      }
      amp*=exp(-24/sr*damp);
    }
  }
  double smooth=0,last=0;
  double decay=1/(chug?.014:.009), grit=(.07+.04*R())*(bass?.56:1.);
  for(int i=0;i<n;i++){
    double t=i/sr;
    smooth=.71*smooth+.29*R(); last=.929*last+.071*smooth;
    double grain=(lead?1.74:1.)*grit*(smooth-last)*exp(-t*decay);
    result[i]=std::min(1.,t/.00065)*(result[i]+grain)*std::clamp((duration-t)/.012,0.,1.);
  }
}
