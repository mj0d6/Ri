import React from 'react';
import { Home, Wallet, Car, Award, FileSearch, FileSignature, Stethoscope, ShieldCheck, HeartHandshake, ArrowLeft } from 'lucide-react';
import Header from './Header';
import Logo from './Logo';
import Footer from './Footer';
import landingHero from '@/assets/images/rifans-waiver-hero-2026.jpg';
export const HealthDisabilityWaiverPage: React.FC<{ landing?: boolean; onApply?: () => void }> = ({ landing, onApply }) => {
  const handleApplyClick = () => {
    if (onApply) { onApply(); return; }
    window.dispatchEvent(
      new CustomEvent('open-waive-form', {
        detail: {
          requestType: 'إعفاء بسبب العجز الصحي',
          serviceTitle: 'تقديم طلب الإعفاء من الالتزامات التمويلية بسبب العجز الصحي',
          prefill: {
            obligationType: 'عجز صحي',
            notes: 'تقديم طلب الإعفاء من الالتزامات التمويلية بسبب العجز الصحي المثبت بتقرير طبي رسمي'
          }
        }
      })
    );
  };


 const heading=(t:string)=><h2 className="border-r-4 border-[#a58b50] pr-3 text-lg font-bold text-[#32153f] mb-4">{t}</h2>;
 const cta=(t:string)=><button type="button" onClick={handleApplyClick} className="w-full flex items-center justify-center gap-3 rounded-xl bg-[#32153f] text-white border border-[#b7a16c] py-3 font-bold">{t}<ArrowLeft size={19} className="text-[#c4ad74]"/></button>;
 return <div dir="rtl" lang="ar" className="min-h-screen bg-[#f9f7f2] text-[#32153f] text-right font-['Tajawal']">
 {landing ? <header className="w-full bg-white flex items-center justify-center py-3 sm:py-5"><Logo className="h-12 sm:h-16 md:h-20" /></header> : <Header/>}
 <main className="max-w-3xl mx-auto" style={{direction:'rtl',textAlign:'right'}}>
 <img src={landingHero} alt="تقديم طلب إعفاء من المنتجات التمويلية - ريفانس المالية" className="block w-full h-auto"/>
 <div className="px-4 py-5 space-y-6 text-sm leading-7">
 <section className="text-center space-y-2"><h1 className="text-2xl font-black">لأن صحتك أولويتنا</h1><h2 className="text-base font-bold">مبادرة الإعفاء من الالتزامات التمويلية بسبب العجز الطبي</h2><p className="text-gray-600">نعمل معك لتجاوز التحديات المالية الناتجة عن ظروفك الصحية، واستعادة التوازن والاستقرار المالي.</p><div className="flex justify-center items-center gap-2 text-[#967b42] text-xs"><ShieldCheck size={18}/>لا رسوم أو مبالغ مقدمة</div></section>
 <section className="border-t border-[#dfd5bd] pt-5">{heading('الالتزامات التمويلية المشمولة')}<div className="grid grid-cols-3 gap-2">{[{I:Home,t:'تمويل عقاري'},{I:Wallet,t:'تمويل شخصي'},{I:Car,t:'تمويل تأجيري'}].map(({I,t})=><div key={t} className="bg-white border border-[#e4dcc8] rounded-xl p-3 flex flex-col items-center gap-2 text-center text-xs font-bold"><I size={26} className="text-[#a58b50]"/>{t}</div>)}</div></section>
 <section>{heading('عن المبادرة')}<p className="text-gray-600">مبادرة متخصصة لدعم العملاء الذين تعذر عليهم سداد التزاماتهم التمويلية نتيجة عارض صحي أو عجز طبي مثبت بتقارير رسمية من الجهات المختصة.</p><div className="bg-[#f1ede3] rounded-xl p-4 mt-3"><div className="flex items-center gap-2 text-[#967b42] font-bold"><Award size={22}/>خبرة وكفاءة مهنية</div><p className="mt-2 font-bold">بحكم خبرتنا وكفاءة فريقنا في ريفانس المكوَّن من نخبة متخصصة في المنازعات المصرفية والتمويلية، نؤكد لك قوة موقفنا ومتابعتنا الدقيقة حتى استلام خطاب المخالصة المالية.</p></div></section>
 <section className="border-t border-[#dfd5bd] pt-5">{heading('رحلة تقديم طلب الإعفاء')}<div className="space-y-4">{[['تقديم الطلب','تعبئة البيانات وإرفاق المستندات.'],['دراسة الحالة','مراجعة التقارير الطبية والالتزامات التمويلية.'],['إعداد ورفع الطلب','إعداد الملف ورفعه إلى الجهة التمويلية المختصة.'],['المتابعة والنتيجة','متابعة الإجراءات حتى صدور القرار النهائي.']].map(([t,d],i)=><div key={t} className="flex items-center gap-3"><div className="w-10 h-10 shrink-0 rounded-full bg-[#efe9d9] text-[#967b42] grid place-items-center font-bold" dir="ltr">0{i+1}</div><div><b>{t}</b><p className="text-xs text-gray-600">{d}</p></div></div>)}</div></section>
 <section className="border-t border-[#dfd5bd] pt-5">{heading('شروط ومتطلبات تقديم الطلب')}<div className="bg-white border border-[#e4dcc8] rounded-xl p-3 divide-y divide-[#efe9dd]">{[{I:Stethoscope,t:'تقرير طبي',d:'تقرير طبي يوضح العارض الصحي وعدم اللياقة الطبية للعمل.'},{I:FileSearch,t:'قرار إنهاء الخدمة',d:'أو قرار التقاعد الطبي.'},{I:FileSignature,t:'تفويض ريفانس المالية',d:'لمتابعة الإجراءات لدى الجهة التمويلية.'}].map(({I,t,d})=><div key={t} className="flex items-center gap-3 py-3"><div className="w-10 h-10 shrink-0 rounded-lg bg-[#f5f0e4] grid place-items-center"><I size={23} className="text-[#a58b50]"/></div><div><b>{t}</b><p className="text-xs text-gray-600">{d}</p></div></div>)}</div></section>
 <section className="rounded-2xl bg-[#280d35] text-white border border-[#b7a16c] p-4 space-y-4"><h2 className="flex items-center gap-3 text-lg font-bold border-b border-white/20 pb-3"><ShieldCheck size={26} className="text-[#c4ad74]"/>المصداقية والشفافية</h2><p>حرصًا من ريفانس المالية على الشفافية والمصداقية، فإن خدمة تقديم طلب الإعفاء من الالتزامات التمويلية بسبب العجز الصحي <b className="text-[#c4ad74]">لا تتطلب أي رسوم أو مبالغ مقدمًا.</b></p><p>وفي حال عدم قبول طلب الإعفاء، لن يتحمل العميل أي رسوم مقابل تقديم الطلب، وتكون أي مستحقات مالية مرتبطة بالخدمة - إن وجدت - بعد قبول طلب الإعفاء رسميًا وإصدار خطاب المخالصة النهائية من الجهة التمويلية المختصة.</p><div className="border-t border-white/20 pt-3 text-center"><b className="text-[#c4ad74]">«ريفانس المالية»</b><p className="text-xs">وضوح في الإجراءات، وشفافية في التعامل</p></div></section>
 <section className="border-t border-[#dfd5bd] pt-5 text-center space-y-3"><HeartHandshake size={42} className="mx-auto text-[#a58b50]"/><h2 className="text-lg font-bold">معك نحو استقرار مالي أفضل</h2><p className="text-gray-600">فريقنا المختص جاهز لمراجعة حالتك والبدء في إجراءات طلبك.</p>{cta('طلب الخدمة الآن')}<p className="text-xs text-gray-600">تخضع الموافقة على الإعفاء للأنظمة والضوابط وقرار الجهة المختصة.</p></section>
 <div dir="ltr" className="border-t border-[#dfd5bd] pt-3 text-center text-xs text-[#967b42]">RIFANS FINANCIAL © 2026</div>
 </div></main>{!landing && <Footer/>}</div>;
};
export default HealthDisabilityWaiverPage;
