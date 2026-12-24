// Registration alone never requests permission or subscribes this browser.
let registration:Promise<ServiceWorkerRegistration>|undefined;
export function prepareWorker(){
  if(!registration) {
    registration=navigator.serviceWorker.register("/sw.js",{scope:"/",updateViaCache:"none"})
      .then(()=>navigator.serviceWorker.ready)
      .catch(error=>{registration=undefined;throw error});
  }
  return registration;
}
export function needsHomeScreen(){
  const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)
    || (navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
  return ios && !matchMedia("(display-mode: standalone)").matches && !(navigator as Navigator&{standalone?:boolean}).standalone;
}
export type Device={registration?:ServiceWorkerRegistration;sub?:PushSubscription;issue?:string};
export async function currentDevice():Promise<Device>{
  if(needsHomeScreen())return {issue:"install"};
  if(!isSecureContext || !("Notification" in window) || !("PushManager" in window) || !("serviceWorker" in navigator)){
    return {issue:"unsupported"};
  }
  let timer:number|undefined;
  try{
    const device=async()=>{
      const sw=await prepareWorker();
      const sub=await sw.pushManager.getSubscription();
      return {registration:sw,sub:sub??undefined,issue:Notification.permission==="denied"?"denied":undefined};
    };
    return await Promise.race([device(),new Promise<Device>(resolve=>{
      timer=window.setTimeout(()=>resolve({issue:"unavailable"}),6500);
    })]);
  }catch{return {issue:"unavailable"}}
  finally{clearTimeout(timer)}
}
function keyBytes(raw:string){
  const padded=raw.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(raw.length/4)*4,"=");
  return Uint8Array.from(atob(padded),ch=>ch.charCodeAt(0));
}
// Call from a tap with the worker and application key already loaded.
export async function subscribeDevice(device:Device,key:string){
  const applicationServerKey=keyBytes(key);
  const manager=device.registration!.pushManager;
  if(Notification.permission!=="granted"){
    const granted=await Notification.requestPermission();
    if(granted!=="granted")throw new Error("Permission declined");
  }
  const old=device.sub?.options?.applicationServerKey;
  if(old){
    const bytes=new Uint8Array(old);
    if(bytes.length!==applicationServerKey.length || !bytes.every((b,i)=>b===applicationServerKey[i])){
      await device.sub!.unsubscribe();
    }
  }
  return manager.subscribe({userVisibleOnly:true,applicationServerKey});
}
export async function clearThisDevice(remove?:(endpoint:string)=>Promise<unknown>){
  try{
    const sw=await navigator.serviceWorker?.getRegistration("/");
    const sub=await sw?.pushManager?.getSubscription();
    if(sub){
      // Revocation on the device still works when the DFE session is expired.
      await Promise.allSettled([sub.unsubscribe(),remove?.(sub.endpoint)]);
    }
    for(const notification of await sw?.getNotifications()??[])notification.close();
  }catch{}
}
