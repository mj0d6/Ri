import { createFileRoute } from "@tanstack/react-router";
import React, { useState } from "react";
import { CheckCircle2, ShieldCheck, HeartHandshake, FileText, Send, Loader2 } from "lucide-react";
import Logo from "@/components/rifans/Logo";
import hero from "@/assets/images/health_waiver_banner_1789958305928.jpg";

const banks = ["البنك الأهلي السعودي","مصرف الراجحي","بنك الرياض","البنك السعودي الأول","البنك السعودي الفرنسي","بنك البلاد","بنك الجزيرة","مصرف الإنماء","شركة تمويلية أخرى"];
const types = ["تمويل شخصي","تمويل عقاري","تمويل تأجيري","أخرى"];
const initial = {fullName:"",nationalId:"",phone:"",email:"",city:"",bank:"",financeType:"",amount:"",condition:"",notes:""};
function WaiverLanding() {
  const [form,setForm] = useState(initial);
  const [consent,setConsent] = useState(false);
  const [loading,setLoading] = useState(false);
  const [status,setStatus] = useState("");
  const [ref,setRef] = useState("");
  const update = (key:keyof typeof initial, value:string) => setForm(p=>({...p,[key]:value}));
  async function submit(e:React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatus("");
    if (!/^1[0-9]{9}$/.test(form.nationalId)) {setStatus("يرجى إدخال رقم هوية صحيح من 10 أرقام.");return;}
    if (!/^05[0-9]{8}$/.test(form.phone)) {setStatus("يرجى إدخال رقم جوال سعودي صحيح يبدأ بـ 05.");return;}
    if (!consent) {setStatus("يجب الموافقة على معالجة البيانات لغرض مراجعة الطلب.");return;}
    setLoading(true);
    try {
      const res = await fetch("/api/waiver", {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...form,consent:true})});
      const result = await res.json().catch(()=>({}));
      if(!res.ok || !result.reference) throw new Error(result.error || "تعذر استلام الطلب، يرجى المحاولة لاحقًا.");
      setRef(result.reference);
      setForm(initial);
      setConsent(false);
    } catch(err) {setStatus(err instanceof Error ? err.message : "تعذر إرسال الطلب.");}
    finally {setLoading(false);}
  }
  const inputClass="mt-2 block w-full rounded-xl border border-[#ded8e1] bg-white px-4 py-3.5 text-base text-[#260c35] outline-none focus:border-[#b99845] focus:ring-2 focus:ring-[#b99845]/20";
  const fields: {key:keyof typeof initial; label:string; required?:boolean; type?:string; placeholder?:string}[] = [
    {key:"fullName",label:"الاسم الكامل",required:true,placeholder:"الاسم الرباعي"},
    {key:"nationalId",label:"رقم الهوية الوطنية / الإقامة",required:true,placeholder:"10 أرقام"},
    {key:"phone",label:"رقم الجوال",required:true,placeholder:"05xxxxxxxx"},
    {key:"email",label:"البريد الإلكتروني (اختياري)",type:"email"},
    {key:"city",label:"المدينة",required:true},
    {key:"amount",label:"إجمالي المديونية التقريبي (ريال)",type:"number",placeholder:"0"},
  ];
  return <div dir="rtl" className="min-h-screen bg-[#fbf9f5] text-[#2a1038] font-['Tajawal']">
    <header className="border-b border-[#e4d9be] bg-white"><div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-3"><Logo className="h-12 w-auto"/><span className="rounded-full border border-[#dfc98a] bg-[#fbf6e6] px-3 py-2 text-xs font-bold text-[#65501e]">خدمة طلب الإعفاء</span></div></header>
    <main className="mx-auto max-w-5xl px-4 pb-16">
      <div className="mx-auto mt-6 overflow-hidden rounded-2xl border border-[#e8e0d0] bg-white shadow-sm"><img src={hero} alt="طلب الإعفاء من الالتزامات التمويلية بسبب العجز الصحي" className="block w-full object-contain"/></div>
      <section className="py-10 text-center"><div className="mb-4 inline-flex items-center gap-2 rounded-full bg-[#f1e9d8] px-4 py-2 text-sm font-bold text-[#836523]"><HeartHandshake size={18}/> مبادرة ريفانس المالية</div><h1 className="text-2xl font-black leading-relaxed sm:text-4xl">طلب الإعفاء من الالتزامات التمويلية</h1><p className="mx-auto mt-4 max-w-2xl text-sm leading-8 text-[#655c67] sm:text-base">إذا ترتب على عارض صحي أو عجز طبي عدم قدرتك على العمل وتعذر سداد التزاماتك التمويلية، يمكنك تقديم بياناتك لمراجعة الحالة والتواصل معك بشأن الإجراءات المناسبة. تقديم الطلب لا يعني ضمان الموافقة على الإعفاء.</p><div className="mt-5 inline-flex items-center gap-2 text-sm font-bold text-[#785d21]"><ShieldCheck size={19}/> بدون تسجيل دخول أو إنشاء حساب</div></section>
      <div className="mx-auto max-w-3xl rounded-3xl border border-[#e8dfd0] bg-white p-5 shadow-[0_18px_55px_rgba(37,7,56,.06)] sm:p-10">
        {ref ? <div className="py-14 text-center"><CheckCircle2 className="mx-auto mb-5 text-green-700" size={56}/><h2 className="text-2xl font-black">تم استلام طلبك</h2><p className="mt-3">رقم المرجع: <strong dir="ltr">{ref}</strong></p><p className="mt-3 text-sm text-[#665b6c]">احتفظ برقم المرجع للمتابعة.</p><button className="mt-8 rounded-xl bg-[#290b38] px-6 py-3 font-bold text-white" onClick={()=>setRef("")}>إرسال طلب جديد</button></div>:
        <><div className="mb-7 flex items-center gap-3 border-b border-[#eee8de] pb-5"><div className="rounded-xl bg-[#2c0c3c] p-3 text-[#e7c272]"><FileText size={24}/></div><div><h2 className="text-xl font-black">نموذج طلب الإعفاء</h2><p className="mt-1 text-sm text-[#786f79]">عبّئ بياناتك الأساسية لإرسال الطلب مباشرة.</p></div></div>
        <form onSubmit={submit} className="space-y-6"><div className="grid grid-cols-1 gap-5 sm:grid-cols-2">{fields.map(field=><label key={field.key} className="block text-sm font-bold">{field.label} {field.required&&<span className="text-red-600">*</span>}<input className={inputClass} value={form[field.key]} onChange={e=>update(field.key,e.target.value)} required={field.required} type={field.type||"text"} min={field.key==="amount"?"0":undefined} inputMode={field.key==="nationalId"||field.key==="phone"?"numeric":undefined} placeholder={field.placeholder} maxLength={field.key==="nationalId"?10:field.key==="phone"?10:undefined}/></label>)}
          <label className="block text-sm font-bold">الجهة التمويلية <span className="text-red-600">*</span><select className={inputClass} required value={form.bank} onChange={e=>update("bank",e.target.value)}><option value="">اختر الجهة</option>{banks.map(b=><option key={b}>{b}</option>)}</select></label>
          <label className="block text-sm font-bold">نوع التمويل <span className="text-red-600">*</span><select className={inputClass} required value={form.financeType} onChange={e=>update("financeType",e.target.value)}><option value="">اختر نوع التمويل</option>{types.map(t=><option key={t}>{t}</option>)}</select></label></div>
          <label className="block text-sm font-bold">وصف الحالة الصحية بصورة مختصرة <span className="text-red-600">*</span><textarea className={inputClass} required rows={3} maxLength={1000} value={form.condition} onChange={e=>update("condition",e.target.value)} placeholder="اذكر تأثير الحالة على القدرة على العمل دون إدخال تفاصيل طبية حساسة غير ضرورية"/></label>
          <label className="block text-sm font-bold">ملاحظات إضافية (اختياري)<textarea className={inputClass} rows={2} maxLength={1000} value={form.notes} onChange={e=>update("notes",e.target.value)}/></label>
          <p className="rounded-xl bg-[#f9f5ea] p-4 text-xs leading-7 text-[#6d5b34]">هذه استمارة طلب أولي؛ لا ترسل تقارير طبية أو مستندات هوية عبر وسائل غير آمنة. قد يتواصل الفريق لطلب المستندات المطلوبة عبر قناة معتمدة. قبول الطلب والإعفاء يخضعان لمراجعة الجهة المختصة.</p>
          <label className="flex cursor-pointer items-start gap-3 text-sm leading-7"><input type="checkbox" className="mt-1 h-5 w-5 accent-[#391447]" checked={consent} onChange={e=>setConsent(e.target.checked)}/><span>أقر بصحة البيانات، وأوافق على استخدامها لغرض دراسة طلب الإعفاء والتواصل معي بشأنه فقط.</span></label>
          {status&&<p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{status}</p>}
          <button disabled={loading} type="submit" className="flex w-full items-center justify-center gap-3 rounded-xl bg-[#2b0a3c] px-5 py-4 text-base font-black text-white shadow-lg transition hover:bg-[#441a56] disabled:opacity-60">{loading?<Loader2 className="animate-spin" size={20}/>:<Send size={20}/>} {loading?"جاري إرسال الطلب...":"إرسال طلب الإعفاء"}</button>
        </form></>}
      </div><footer className="py-10 text-center text-xs text-[#77707a]">© ريفانس المالية — طلب الإعفاء من الالتزامات التمويلية</footer>
    </main>
  </div>;
}
export const Route = createFileRoute("/")({ssr:false,head:()=>({meta:[{title:"طلب الإعفاء | ريفانس المالية"},{name:"description",content:"طلب الإعفاء من الالتزامات التمويلية بدون تسجيل دخول"}]}),component:WaiverLanding});
