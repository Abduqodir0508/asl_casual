import Link from 'next/link';
import { ArrowLeft, ShieldCheck, Lock, Truck, Phone } from 'lucide-react';
import { BRAND } from '@asl/shared';
import { ACMonogram } from '@/components/ACMonogram';

export const metadata = {
  title: 'Maxfiylik siyosati va Foydalanish shartlari — ASL CASUAL',
  description:
    'ASL CASUAL xavfsiz xarid, shaxsiy ma’lumotlarni himoya qilish va buyurtma shartlari.',
};

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-obsidian text-offwhite">
      <header className="sticky top-0 z-30 bg-obsidian/90 backdrop-blur-xl border-b border-slateBorder">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-3">
            <ACMonogram size={34} />
            <span className="font-serif text-lg tracking-[0.14em]">
              {BRAND.name}
            </span>
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs text-mist/70 hover:text-offwhite transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Bosh sahifa
          </Link>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-10">
        <div className="space-y-3 border-b border-slateBorder pb-8">
          <p className="inline-flex items-center gap-2 text-[10px] uppercase tracking-[0.26em] text-stone">
            <ShieldCheck className="w-3.5 h-3.5" />
            Xavfsiz xarid & Ishonch
          </p>
          <h1 className="font-serif text-4xl sm:text-5xl text-offwhite leading-tight">
            Maxfiylik siyosati va Foydalanish shartlari
          </h1>
          <p className="text-xs text-mist/55">
            Oxirgi yangilanish: 2026-yil • {BRAND.name} ({BRAND.handle})
          </p>
        </div>

        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-charcoal border border-slateBorder rounded-2xl p-5 space-y-2">
            <Lock className="w-5 h-5 text-stone" />
            <h2 className="font-serif text-xl">Ma’lumotlar himoyasi</h2>
            <p className="text-xs text-mist/65 leading-relaxed">
              Parollar kriptografik `scrypt` algoritmi va tasodifiy `salt` bilan
              xeshlangan holda saqlanadi. Ochiq parollar hech qachon yozilmaydi.
            </p>
          </div>
          <div className="bg-charcoal border border-slateBorder rounded-2xl p-5 space-y-2">
            <Truck className="w-5 h-5 text-stone" />
            <h2 className="font-serif text-xl">Aniq yetkazib berish</h2>
            <p className="text-xs text-mist/65 leading-relaxed">
              Toshkent bo‘ylab manzil va xarita koordinatalari faqat buyurtmani
              kuryer orqali tezkor yetkazish maqsadida ishlatiladi.
            </p>
          </div>
          <div className="bg-charcoal border border-slateBorder rounded-2xl p-5 space-y-2">
            <ShieldCheck className="w-5 h-5 text-stone" />
            <h2 className="font-serif text-xl">Uchinchi shaxslarga bermaslik</h2>
            <p className="text-xs text-mist/65 leading-relaxed">
              Telefon raqamingiz, ismingiz va manzilingiz reklama yoki begona
              kompaniyalarga hech qachon sotilmaydi va ulashilmaydi.
            </p>
          </div>
        </section>

        <article className="space-y-6 text-sm text-mist/80 leading-relaxed bg-charcoal/50 border border-slateBorder rounded-2xl p-6 sm:p-8">
          <section className="space-y-2">
            <h2 className="font-serif text-2xl text-offwhite">
              1. Qanday ma’lumotlarni yig‘amiz
            </h2>
            <p>
              Ro‘yxatdan o‘tish va buyurtma berish jarayonida biz faqat zarur
              ma’lumotlarni yig‘amiz: ismingiz, `+998` telefon raqamingiz,
              yetkazib berish manzili (va ixtiyoriy xarita koordinatalari) hamda
              tanlangan mahsulotlar ro‘yxati.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-serif text-2xl text-offwhite">
              2. Foydalanish shartlari
            </h2>
            <p>
              Barcha narxlar O‘zbekiston so‘mida (`UZS`) ko‘rsatilgan. Buyurtma
              berilgandan so‘ng administratorimiz siz bilan `+998 (94) 889-44-02`
              raqami orqali bog‘lanib, o‘lcham va yetkazib berish vaqtini
              tasdiqlaydi.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-serif text-2xl text-offwhite">
              3. Almashtirish va qaytarish
            </h2>
            <p>
              Mahsulot yorlig‘i va asl ko‘rinishi saqlangan holda, xarid qilingan
              kundan boshlab kelishilgan tartibda o‘lchamini almashtirish
              imkoniyati mavjud.
            </p>
          </section>

          <section id="oferta" className="space-y-2 pt-4 border-t border-slateBorder">
            <h2 className="font-serif text-2xl text-offwhite">4. Ommaviy oferta</h2>
            <p>
              Sayt yoki Telegram Mini App orqali buyurtma berish ushbu ommaviy
              oferta shartlarini qabul qilish hisoblanadi. Mahsulot narxlari va
              qoldig‘i buyurtma tasdiqlangan vaqtdagi holatga ko‘ra belgilanadi.
            </p>
          </section>

          <section id="cookies" className="space-y-2 pt-4 border-t border-slateBorder">
            <h2 className="font-serif text-2xl text-offwhite">5. Cookie fayllari</h2>
            <p>
              Sayt savatingiz, sevimli mahsulotlaringiz va tanlangan tilingizni
              (UZ/RU) saqlash uchun texnik cookie / localStorage fayllaridan
              foydalanadi.
            </p>
          </section>

          <section id="rekvizitlar" className="space-y-2 pt-4 border-t border-slateBorder">
            <h2 className="font-serif text-2xl text-offwhite">6. Rekvizitlar va bog‘lanish</h2>
            <p className="text-mist/70">
              Brend: <strong className="text-offwhite">{BRAND.name}</strong> • Hudud: Toshkent, O‘zbekiston
            </p>
            <p className="flex items-center gap-2 text-offwhite tabular-nums">
              <Phone className="w-4 h-4 text-stone" />
              <a href={`tel:${BRAND.phoneRaw}`} className="hover:text-stone transition-colors">
                {BRAND.phone}
              </a>
              <span className="text-mist/40">|</span>
              <a
                href={BRAND.telegramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-stone hover:underline"
              >
                @aslcasual_bot
              </a>
            </p>
            <p className="text-xs text-mist/45 pt-2">
              © 2026 {BRAND.name}. Barcha huquqlar himoyalangan.
            </p>
          </section>
        </article>
      </main>
    </div>
  );
}
