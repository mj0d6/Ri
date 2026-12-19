import { createFileRoute } from "@tanstack/react-router";
import HealthDisabilityWaiverPage from "@/components/rifans/HealthDisabilityWaiverPage";

import React,{useEffect,useRef,useState} from "react";
import {ArrowRight,Plus,Trash2,Send,Loader2,CheckCircle2} from "lucide-react";
const places:Record<string,string[]>={"الرياض":["الرياض","الخرج","الدرعية","المجمعة"],"مكة المكرمة":["مكة المكرمة","جدة","الطائف","القنفذة","رابغ","الليث"],"المدينة المنورة":["المدينة المنورة","ينبع","العلا"],"المنطقة الشرقية":["الدمام","الخبر","الظهران","الأحساء","القطيف","الجبيل"],"عسير":["أبها","خميس مشيط","بيشة"],"جازان":["جازان","صبيا","أبو عريش"],"القصيم":["بريدة","عنيزة","الرس"],"تبوك":["تبوك","ضباء","الوجه"],"حائل":["حائل"],"نجران":["نجران","شرورة"],"الباحة":["الباحة","بلجرشي"],"الجوف":["سكاكا","القريات"],"الحدود الشمالية":["عرعر","رفحاء","طريف"]};
const banks=["البنك الأهلي السعودي (SNB)","مصرف الراجحي","مصرف الإنماء","بنك الرياض","البنك السعودي الأول (SAB)","البنك السعودي الفرنسي","بنك البلاد","بنك الجزيرة","البنك العربي الوطني","البنك السعودي للاستثمار","بنك التنمية الاجتماعية","شركة تمويلية أخرى"];
const types=["تمويل شخصي","تمويل عقاري","تمويل سيارات","تمويل تأجيري","بطاقة ائتمانية","تمويل أعمال","أخرى"];
const jobs=["موظف قطاع حكومي","موظف قطاع خاص","متقاعد","عاطل عن العمل","عمل حر","أخرى"];
const docs=["تقرير طبي","قرار إنهاء خدمة","إثبات عجز","شهادة وفاة","كشف حساب تمويلي","خطاب من البنك","مستند آخر"];
const empty={first:"",middle:"",last:"",id:"",mobile:"",region:"",city:"",age:"",job:"",bank:"",summary:""};
type Data=typeof empty;
type Product={key:number,type:string,account:string,amount:string};
type Attachment={key:number,type:string,file:File|null};
const field="w-full min-w-0 rounded-[10px] border border-[#eff0f2] bg-[#f7f8fa] h-8 px-2 py-1 text-right text-[12px] text-[#260f34] placeholder:text-[#a8a4a5] outline-none focus:border-[#c1ac74] focus:ring-2 focus:ring-[#cfbc8c]/20";
const label="mb-1 block text-right text-[10px] font-extrabold text-[#250d32]";
function Signature({setValue}:{setValue:(v:string)=>void}){
const el=useRef<HTMLCanvasElement>(null),drawing=useRef(false),drawn=useRef(false);
useEffect(()=>{const c=el.current;if(!c)return;const d=Math.min(devicePixelRatio||1,3);c.width=c.clientWidth*d;c.height=175*d;const ctx=c.getContext("2d");if(ctx){ctx.scale(d,d);ctx.lineWidth=2.2;ctx.strokeStyle="#260d35";ctx.lineCap="round";ctx.lineJoin="round";}},[]);
const pos=(e:React.PointerEvent<HTMLCanvasElement>)=>{const r=e.currentTarget.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top] as const;};
return <div><div className="mb-2 flex items-center justify-between"><b>التوقيع الإلكتروني <span className="text-red-500">*</span></b><button className="text-sm text-red-500" type="button" onClick={()=>{const c=el.current;if(c)c.getContext("2d")?.clearRect(0,0,c.width,c.height);drawn.current=false;setValue("");}}>مسح التوقيع</button></div><canvas aria-label="مربع التوقيع الإلكتروني" className="h-[175px] w-full touch-none rounded-2xl border border-[#d8c9a3] bg-white" ref={el} onPointerDown={e=>{e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);drawing.current=true;const [x,y]=pos(e);const ctx=el.current?.getContext("2d");ctx?.beginPath();ctx?.moveTo(x,y);}} onPointerMove={e=>{if(!drawing.current)return;e.preventDefault();const [x,y]=pos(e);const ctx=el.current?.getContext("2d");ctx?.lineTo(x,y);ctx?.stroke();drawn.current=true;}} onPointerUp={()=>{drawing.current=false;if(drawn.current&&el.current)setValue(el.current.toDataURL("image/png"));}} onPointerCancel={()=>{drawing.current=false;}}/><p className="mt-2 text-center text-xs text-[#a6a093]">يرجى التوقيع داخل المربع باستخدام الإصبع أو المؤشر</p></div>;
}
function Waiver({onBack}:{onBack:()=>void}){
const [data,setData]=useState<Data>(empty),[products,setProducts]=useState<Product[]>([{key:1,type:"",account:"",amount:""}]),[files,setFiles]=useState<Attachment[]>([{key:1,type:"",file:null}]),[accepted,setAccepted]=useState([false,false]),[signature,setSignature]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState(""),[success,setSuccess]=useState("");
const [ref] = useState("يصدر عند إرسال الطلب");
const set=(k:keyof Data,v:string)=>setData(o=>({...o,[k]:v,...(k==="region"?{city:""}:{})}));
const sum=products.reduce((t,p)=>t+(Number(p.amount)||0),0);
const text=(k:keyof Data,placeholder:string,required=true)=> <input className={field} value={data[k]} onChange={e=>set(k,e.target.value)} required={required} placeholder={placeholder}/>;
const sel=(value:string,fn:(v:string)=>void,options:string[],placeholder:string,disabled=false)=><select className={field} value={value} required disabled={disabled} onChange={e=>fn(e.target.value)} aria-label={placeholder}><option value="">{placeholder}</option>{options.map(o=><option key={o}>{o}</option>)}</select>;
const labelled=(title:string,control:React.ReactNode,help?:string)=><label className="block min-w-0"><span className={label}>{title} <span className="text-red-500">*</span></span>{control}{help&&<span className="mt-1 block text-right text-xs text-[#a29b8f]">{help}</span>}</label>;
async function send(e:React.FormEvent<HTMLFormElement>){e.preventDefault();setError("");
if(!/^[12]\d{9}$/.test(data.id)){setError("يرجى إدخال هوية أو إقامة صحيحة من 10 أرقام.");return;}
if(!/^05\d{8}$/.test(data.mobile)){setError("رقم الجوال يجب أن يبدأ بـ 05 ويتكون من 10 أرقام.");return;}
if(products.some(p=>!p.type||!p.amount||Number(p.amount)<=0)){setError("يرجى تحديد نوع كل منتج ومبلغه المتبقي.");return;}
if(!accepted.every(Boolean)){setError("يجب قبول التفويض والشروط والأحكام.");return;}
if(!signature){setError("يرجى إضافة التوقيع الإلكتروني.");return;}
if(files.some(f=>f.file&&!f.type)){setError("يرجى اختيار نوع كل مرفق.");return;}
if(files.some(f=>f.file&&(f.file.size>8*1024*1024||!(/\.(pdf|png|jpe?g|webp)$/i.test(f.file.name))))){setError("الملفات المقبولة PDF أو صور بحجم لا يتجاوز 8 ميجابايت لكل ملف.");return;}
setBusy(true);
try {
  const chosen = files.filter(f => f.file);
  if (chosen.length > 6) throw Error("الحد الأقصى ستة مرفقات.");
  const size = chosen.reduce((total, f) => total + (f.file?.size || 0), 0);
  if (size > 20 * 1024 * 1024) throw Error("مجموع المرفقات لا يتجاوز 20 ميجابايت.");
  const { upload } = await import("@vercel/blob/client");
  const uploads: Array<{ type: string; name: string; pathname: string }> = [];
  for (const item of chosen) {
    const file = item.file!;
    const ext = file.name.split(".").pop()?.toLowerCase() || "";
    if (!["pdf", "png", "jpg", "jpeg", "webp"].includes(ext)) throw Error("نوع المرفق غير مدعوم.");
    const safe = (file.name.slice(0, -ext.length - 1).replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 60) || "document");
    const path = "waiver-inbox/" + crypto.randomUUID() + "/" + safe + "." + ext;
    let uploaded: { pathname: string };
    try {
      uploaded = await Promise.race([
        upload(path, file, { access: "private", handleUploadUrl: "/api/waiver-upload" }),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error("انتهت مهلة رفع المستند؛ يرجى المحاولة مجددًا.")), 45000)),
      ]);
    } finally { /* The upload timeout rejects stalled requests. */ }
    uploads.push({ type: item.type, name: file.name, pathname: uploaded.pathname });
  }
  const payload = {
    details: data,
    products: products.map(({type,account,amount}) => ({type,account,amount:Number(amount)})),
    consents: accepted,
    signature,
    attachments: uploads,
  };
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25000);
  let r: Response;
  try {
    r = await fetch("/api/waiver", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } finally { clearTimeout(timeout); }
  const obj = await r.json().catch(() => ({}));
  if (!r.ok || !obj.reference) throw Error(obj.error || "تعذر حفظ الطلب حاليًا.");
  setSuccess(obj.reference);
  window.scrollTo({top: 0, behavior: "smooth"});
} catch(err) {
  setError(err instanceof Error && err.name === "AbortError" ? "انتهت مهلة الاتصال بالخادم. قد يكون الطلب وصل بالفعل؛ يرجى التحقق قبل إعادة الإرسال." : err instanceof Error ? err.message : "تعذر إرسال الطلب. حاول مرة أخرى.");
} finally { setBusy(false); }}
return <div dir="rtl" className="min-h-screen bg-[#fcfafb] font-['Tajawal',sans-serif] text-[#250b33]"><header className="sticky top-0 z-20 flex h-[56px] items-center justify-center border-b border-[#eae3d6] bg-white/95 px-4 backdrop-blur"><b className="text-base sm:text-lg">نموذج طلب الإعفاء</b><button type="button" aria-label="رجوع" onClick={onBack} className="absolute right-5"><ArrowRight size={22}/></button></header><main className="mx-auto max-w-4xl px-[7px] pb-16 pt-2 sm:px-6"><section id="waiver-form" className="scroll-mt-16 rounded-xl border border-[#e2d3b0] bg-white p-[10px] shadow-sm sm:p-7"><div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-[14px] font-black sm:text-xl">بيانات الطلب الأساسية</h1><span className="rounded-full border border-[#e4d9b8] bg-[#fffcf4] px-2.5 py-1 font-mono text-[10px] font-bold text-[#b7a06a]" dir="ltr">{ref}</span></div><p className="mt-2 text-[11px] text-[#a49d91]">يرجى تعبئة جميع البيانات المطلوبة بدقة لضمان سرعة معالجة الطلب.</p><hr className="my-4 border-[#f0eef0]"/>
{success?<div className="py-16 text-center"><CheckCircle2 className="mx-auto mb-4 text-green-700" size={54}/><h2 className="text-2xl font-bold">تم استلام طلبك</h2><p className="mt-3">الرقم المرجعي: {success}</p></div>:<form className="space-y-[10px]" onSubmit={send}>
{labelled("الاسم الثلاثي",<div className="grid grid-cols-3 gap-2">{text("first","الأول")}{text("middle","الأوسط")}{text("last","العائلة")}</div>)}
<div className="grid grid-cols-2 gap-2">{labelled("رقم الهوية",<input className={field} value={data.id} inputMode="numeric" required pattern="[12][0-9]{9}" maxLength={10} placeholder="10 أرقام" onChange={e=>set("id",e.target.value.replace(/\D/g,""))}/>)}{labelled("رقم الجوال",<input className={field} required value={data.mobile} inputMode="tel" maxLength={10} placeholder="05xxxxxxxx" onChange={e=>set("mobile",e.target.value.replace(/\D/g,""))}/>,"يبدأ بـ 05 - 10 أرقام")}</div>
<div className="grid grid-cols-2 gap-2">{labelled("المنطقة",sel(data.region,v=>set("region",v),Object.keys(places),"اختر المنطقة"))}{labelled("المدينة",sel(data.city,v=>set("city",v),places[data.region]||[],"اختر المدينة",!data.region))}</div>
<div className="grid grid-cols-2 gap-2">{labelled("العمر",<input className={field} value={data.age} inputMode="numeric" type="number" required min={18} max={120} placeholder="بالسنوات" onChange={e=>set("age",e.target.value.replace(/\D/g,""))}/>)}{labelled("الحالة الوظيفية",sel(data.job,v=>set("job",v),jobs,"اختر الحالة"))}</div>
{labelled("الجهة المالية",sel(data.bank,v=>set("bank",v),banks,"اختر البنك أو الجهة التمويلية"))}
<div className="mt-8 rounded-2xl border border-[#e7d9b9] bg-gradient-to-b from-white to-[#fcfaf4] p-4 sm:p-6"><h2 className="mb-4 text-[14px] font-black">المنتجات التمويلية</h2>{products.map((p,i)=><div key={p.key} className="mb-5 border-b border-[#efe9db] pb-5 last:border-0">{i>0&&<div className="mb-3 flex items-center justify-between"><b>المنتج {i+1}</b><button type="button" className="flex items-center gap-1 text-red-600" onClick={()=>setProducts(v=>v.filter(x=>x.key!==p.key))}><Trash2 size={15}/> حذف</button></div>}<div className="grid grid-cols-2 gap-2"><label><span className="mb-2 block text-[10px] font-bold text-[#9e9585]">نوع المنتج</span>{sel(p.type,v=>setProducts(old=>old.map(x=>x.key===p.key?{...x,type:v}:x)),types,"اختر النوع")}</label><label><span className="mb-2 block text-[10px] font-bold text-[#9e9585]">رقم حساب التمويل (اختياري)</span><input className={field} value={p.account} inputMode="numeric" placeholder="رقم الحساب" onChange={e=>setProducts(old=>old.map(x=>x.key===p.key?{...x,account:e.target.value.replace(/\D/g,"")}:x))}/></label></div><label className="mt-4 block"><span className="mb-2 block text-[10px] font-bold text-[#9e9585]">المبلغ المتبقي</span><input className={field} required min="0.01" step="0.01" inputMode="numeric" type="number" placeholder="0.00" value={p.amount} onChange={e=>setProducts(old=>old.map(x=>x.key===p.key?{...x,amount:e.target.value}:x))}/></label></div>)}<button type="button" className="mx-auto flex items-center gap-2 rounded-full border border-[#dfd0af] bg-white px-5 py-2 text-xs font-bold" onClick={()=>setProducts(p=>[...p,{key:Math.max(...p.map(x=>x.key))+1,type:"",account:"",amount:""}])}><Plus size={17}/> هل تريد إضافة منتج آخر؟</button><div className="mt-6 flex items-center justify-between border-t border-[#efe8d9] pt-5"><b className="text-[#9f9789]">المجموع الكلي:</b><strong className="text-lg" dir="ltr">ر.س {sum.toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2})}</strong></div></div>
<label className="block"><span className="mb-3 block text-sm font-extrabold">ملخص الحالة (اختياري)</span><textarea className={field+" !h-[80px] min-h-[80px] resize-y"} value={data.summary} maxLength={1500} placeholder="اكتب نبذة مختصرة عن سبب طلب الإعفاء..." onChange={e=>set("summary",e.target.value)}/></label>
<div><h3 className="mb-4 text-sm font-extrabold">المرفقات الداعمة</h3>{files.map((f,i)=><div key={f.key} className="mb-3 flex items-center gap-2"><select aria-label="نوع المرفق" value={f.type} onChange={e=>setFiles(old=>old.map(x=>x.key===f.key?{...x,type:e.target.value}:x))} className="w-[42%] rounded-xl border border-[#e8e2d7] bg-white px-2 py-2 text-xs"><option value="">نوع المرفق</option>{docs.map(d=><option key={d}>{d}</option>)}</select><label className="min-w-0 flex-1 cursor-pointer truncate rounded-xl border border-[#e8e2d7] bg-[#fafbfc] px-3 py-2 text-xs">{f.file?.name||"اختر ملفًا..."}<input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" className="sr-only" onChange={e=>setFiles(old=>old.map(x=>x.key===f.key?{...x,file:e.target.files?.[0]||null}:x))}/></label>{i>0&&<button type="button" aria-label="حذف مرفق" className="text-red-600" onClick={()=>setFiles(old=>old.filter(x=>x.key!==f.key))}><Trash2 size={17}/></button>}</div>)}<button type="button" className="mx-auto mt-4 flex items-center gap-2 rounded-full border border-[#dfd0af] px-5 py-2 text-xs" onClick={()=>setFiles(p=>[...p,{key:Math.max(...p.map(x=>x.key))+1,type:"",file:null}])}><Plus size={17}/> هل تريد إضافة مرفق آخر؟</button></div>
<div className="space-y-4 rounded-2xl border border-[#eff0f1] bg-[#f8f9fa] p-4 text-[12px] leading-5 sm:p-6">{[<>أوافق على <b className="text-[#b7a46d]">تفويض ريفانس المالية</b> بالاطلاع على المستندات ودراسة الحالة ومتابعة الإجراءات مع الجهات التمويلية.</>,<>أوافق على <b className="text-[#b7a46d]">الشروط والأحكام</b>، وأتعهد بصحة جميع البيانات المدخلة والمرفقات.</>].map((txt,i)=><label key={i} className="flex cursor-pointer items-start gap-3"><input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-[#b8a570]" checked={accepted[i]} onChange={e=>setAccepted(a=>a.map((x,j)=>i===j?e.target.checked:x))}/><span>{txt}</span></label>)}</div>
<Signature setValue={setSignature}/><p className="text-xs leading-6 text-[#968f84]">تقديم الطلب لا يعني الموافقة على الإعفاء. لا تُرسل بيانات حساسة ما لم تتأكد من أن الخدمة معتمدة لاستقبالها.</p>{error&&<p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}<button disabled={busy} type="submit" className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#2b0d3c] px-4 py-2.5 text-sm font-black text-white disabled:opacity-50">{busy?<Loader2 className="animate-spin" size={19}/>:<Send size={19}/>} {busy?"جارٍ إرسال الطلب...":"إرسال طلب الإعفاء"}</button></form>}</section><footer className="py-10 text-center text-xs text-[#a1988d]">© ريفانس المالية — طلب الإعفاء</footer></main></div>;
}
export const Route=createFileRoute("/")({ssr:true,head:()=>({meta:[{"title":"ريفانس المالية"},{"name":"description","content":"تقديم طلب الإعفاء من الالتزامات التمويلية بسبب العجز الصحي"},{"property":"og:title","content":"ريفانس المالية"},{"property":"og:description","content":"تقديم طلب الإعفاء من الالتزامات التمويلية بسبب العجز الصحي"},{"property":"og:type","content":"website"},{"property":"og:image","content":"https://rifans-waiver.vercel.app/health-waiver-banner.jpg"},{"property":"og:url","content":"https://rifans-waiver.vercel.app/"},{"name":"twitter:card","content":"summary_large_image"},{"name":"twitter:title","content":"ريفانس المالية"},{"name":"twitter:description","content":"تقديم طلب الإعفاء من الالتزامات التمويلية بسبب العجز الصحي"},{"name":"twitter:image","content":"https://rifans-waiver.vercel.app/health-waiver-banner.jpg"}]}),component:Entry});

function Entry(){const [form,setForm]=useState(false);const go=(v:boolean)=>{setForm(v);window.scrollTo(0,0);};return form?<Waiver onBack={()=>go(false)}/>:<div className="waiver-intro"><style>{`@media(max-width:639px){.waiver-intro main{padding-left:10px;padding-right:10px}.waiver-intro main h1,.waiver-intro main h2{font-size:15px;line-height:1.6}.waiver-intro main h3{font-size:14px}.waiver-intro main p,.waiver-intro main li{font-size:12px;line-height:1.9}.waiver-intro main .p-5{padding:12px}.waiver-intro main .space-y-10>*+*{margin-top:20px}.waiver-intro main .space-y-8>*+*{margin-top:14px}.waiver-intro main .space-y-4>*+*{margin-top:10px}.waiver-intro main .-mx-4{margin-inline:-10px}.waiver-intro header{height:48px}.waiver-intro header img{max-height:34px}.waiver-intro main button{font-size:12px}.waiver-intro main button.rounded-full{padding:10px 30px}}`}</style><HealthDisabilityWaiverPage landing onApply={()=>go(true)}/></div>}
