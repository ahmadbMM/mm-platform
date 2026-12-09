// The privacy notice for venue logins (#privacy, linked from the footer, open signed in or out).
//
// DRAFT - PENDING OWNER APPROVAL (2026-10-04). Written from what the portal and its database
// (rentals migrations 20261003150000 ... 20261004130000) actually hold. The retention periods marked
// "proposed" are suggestions for the owner to confirm or change. Until the owner approves it the page
// says it is a draft, and nobody is asked to accept it (no acceptance gate, on purpose).

import { app } from "./app";
import { MM_EMAIL } from "./contact";
import { clear, h } from "./dom";
import type { Lang } from "./strings";

export const PRIVACY_STATUS = "draft" as const;
export const PRIVACY_VERSION = "2026-10-04-draft";

type Section = { title: string; items: string[] };
type Notice = { title: string; draft: string; intro: string; sections: Section[]; back: string };

const NOTICE: Record<Lang, Notice> = {
  en: {
    title: "Privacy notice for venue logins",
    draft: "Draft: this notice is waiting for MicroMobility's approval and may change.",
    intro: "MicroMobility runs this portal so cafés and restaurants can host the breakfast after our Saturday social ride. This notice explains what personal data the portal keeps about the people who sign in for a venue, why, for how long, and your rights under Saudi Arabia's Personal Data Protection Law (PDPL).",
    sections: [
      { title: "What we keep", items: [
        "The venue's contact person: name, mobile number and email, as the venue or MicroMobility entered them.",
        "Your login: your email or mobile number, your name, your role (owner, manager or viewer), whether the login is active, and when you last signed in. Your password is stored only as a one-way hash that nobody can read.",
        "Your signed-in devices: when each sign-in started and was last used, when it expires, and the browser's description (user agent). The sign-in token itself is kept only as a hash.",
        "Failed sign-in attempts: a count per login, used to pause sign-in after repeated failures.",
        "What you do in the portal: the dates you request or cancel (with the reason you give), your notes, your feedback after a breakfast, and an audit record of who changed each booking and when.",
        "Visit statistics: Cloudflare Web Analytics records page views, the page address, and browser and device timing, with no cookies.",
      ] },
      { title: "Why we use it", items: [
        "To run the breakfast programme with your venue: dates, confirmations, cancellations and the ride's breakfast stop.",
        "To contact the venue about its bookings, including on the day of a breakfast.",
        "To keep the portal secure: sign-in, sign-out, password changes and stopping repeated failed attempts.",
        "To see how the portal is used and keep it working and fast.",
        "Our basis is the agreement between your venue and MicroMobility, and our legitimate interest in keeping the service secure.",
      ] },
      { title: "Who sees it", items: [
        "MicroMobility staff who manage venues.",
        "Our service providers, only to run the portal: Supabase (the database) and Cloudflare (the portal's hosting and visit statistics).",
        "Riders see your venue's name, map link and offer for riders, never your personal contact details or login.",
        "We do not sell personal data.",
      ] },
      { title: "How long we keep it", items: [
        "Sign-in sessions end after 30 days, or after 14 days without use, and are then deleted when you next sign in or sooner.",
        "Failed sign-in counts reset after a successful sign-in, and after a day without failures.",
        "Logins, contact details and booking records: while your venue works with MicroMobility, then for up to 2 years for our records (proposed, to be confirmed).",
      ] },
      { title: "Your rights", items: [
        "Under the PDPL you may ask to be told how your data is used, to get a copy of it, to have it corrected or completed, and to have it deleted when we no longer need it.",
        "You may also withdraw consent where we rely on it, and complain to the Saudi Data and AI Authority (SDAIA).",
        `To use any of these rights, email ${MM_EMAIL}. We answer within 30 days.`,
      ] },
    ],
    back: "Back to the portal",
  },
  ar: {
    title: "إشعار الخصوصية لحسابات المنشآت",
    draft: "مسودة: هذا الإشعار بانتظار اعتماد مايكروموبيليتي وقد يتغيّر.",
    intro: "تدير مايكروموبيليتي هذه البوابة لتستضيف المقاهي والمطاعم فطور ما بعد جولة السبت الاجتماعية. يوضّح هذا الإشعار البيانات الشخصية التي تحفظها البوابة عن الأشخاص الذين يسجّلون الدخول باسم منشأة، وسبب ذلك، ومدته، وحقوقك بموجب نظام حماية البيانات الشخصية في المملكة العربية السعودية.",
    sections: [
      { title: "ما نحفظه", items: [
        "بيانات مسؤول التواصل في المنشأة: الاسم ورقم الجوال والبريد الإلكتروني كما أدخلتها المنشأة أو مايكروموبيليتي.",
        "حسابك: بريدك أو رقم جوالك، واسمك، ودورك (مالك أو مدير أو مُطّلع)، وحالة الحساب، وآخر تسجيل دخول. تُحفظ كلمة المرور بصيغة مشفّرة باتجاه واحد لا يمكن لأحد قراءتها.",
        "أجهزتك المسجّل دخولها: وقت بدء كل تسجيل دخول وآخر استخدام له وموعد انتهائه، ووصف المتصفح. ويُحفظ رمز الدخول نفسه بصيغة مشفّرة فقط.",
        "محاولات الدخول الفاشلة: عددها لكل حساب، لإيقاف الدخول مؤقتًا بعد تكرار الفشل.",
        "ما تقوم به في البوابة: التواريخ التي تطلبها أو تلغيها (مع السبب الذي تذكره)، وملاحظاتك، وتقييمك بعد الفطور، وسجل يبيّن من غيّر كل حجز ومتى.",
        "إحصاءات الزيارات: تسجّل Cloudflare Web Analytics مشاهدات الصفحات وعنوان الصفحة وتوقيت المتصفح والجهاز، دون ملفات تعريف الارتباط.",
      ] },
      { title: "لماذا نستخدمها", items: [
        "لإدارة برنامج الفطور مع منشأتك: التواريخ والتأكيدات والإلغاءات ومحطة الفطور في الجولة.",
        "للتواصل مع المنشأة بشأن حجوزاتها، بما في ذلك يوم الفطور.",
        "لحماية البوابة: تسجيل الدخول والخروج وتغيير كلمة المرور ومنع المحاولات الفاشلة المتكررة.",
        "لمعرفة كيفية استخدام البوابة والحفاظ على عملها وسرعتها.",
        "أساس ذلك الاتفاق بين منشأتك ومايكروموبيليتي، ومصلحتنا المشروعة في حماية الخدمة.",
      ] },
      { title: "من يطّلع عليها", items: [
        "موظفو مايكروموبيليتي المسؤولون عن المنشآت.",
        "مزوّدو خدماتنا لتشغيل البوابة فقط: Supabase (قاعدة البيانات) وCloudflare (استضافة البوابة وإحصاءات الزيارات).",
        "يرى الدرّاجون اسم منشأتك ورابط موقعها وعرضها لهم، ولا يرون بيانات التواصل الشخصية أو بيانات الدخول.",
        "لا نبيع البيانات الشخصية.",
      ] },
      { title: "مدة الحفظ", items: [
        "تنتهي جلسات الدخول بعد 30 يومًا، أو بعد 14 يومًا دون استخدام، ثم تُحذف.",
        "يُصفَّر عدد المحاولات الفاشلة بعد دخول ناجح، وبعد يوم دون محاولات فاشلة.",
        "الحسابات وبيانات التواصل وسجلات الحجز: طوال تعاون منشأتك مع مايكروموبيليتي، ثم حتى سنتين لسجلاتنا (مقترح، بانتظار التأكيد).",
      ] },
      { title: "حقوقك", items: [
        "بموجب النظام يحق لك أن تعرف كيف تُستخدم بياناتك، وأن تحصل على نسخة منها، وأن تطلب تصحيحها أو استكمالها، وأن تطلب حذفها متى انتهت الحاجة إليها.",
        "ويحق لك سحب موافقتك حيث نعتمد عليها، وتقديم شكوى إلى الهيئة السعودية للبيانات والذكاء الاصطناعي (سدايا).",
        `لممارسة أي من هذه الحقوق راسلنا على ${MM_EMAIL}، ونرد خلال 30 يومًا.`,
      ] },
    ],
    back: "العودة إلى البوابة",
  },
  ms: {
    title: "Notis privasi untuk log masuk premis",
    draft: "Draf: notis ini sedang menunggu kelulusan MicroMobility dan mungkin berubah.",
    intro: "MicroMobility mengendalikan portal ini supaya kafe dan restoran boleh menjadi tuan rumah sarapan selepas Kayuhan Sosial Sabtu kami. Notis ini menerangkan data peribadi yang disimpan oleh portal tentang orang yang log masuk bagi pihak premis, sebabnya, tempoh ia disimpan, dan hak anda di bawah Undang-Undang Perlindungan Data Peribadi (PDPL) Arab Saudi.",
    sections: [
      { title: "Apa yang kami simpan", items: [
        "Orang hubungan premis: nama, nombor telefon bimbit dan e-mel, seperti yang dimasukkan oleh premis atau MicroMobility.",
        "Akaun log masuk anda: e-mel atau nombor telefon bimbit anda, nama anda, peranan anda (pemilik, pengurus atau pemerhati), sama ada akaun log masuk itu aktif, dan bila anda kali terakhir log masuk. Kata laluan anda disimpan hanya sebagai cincangan sehala yang tidak boleh dibaca oleh sesiapa pun.",
        "Peranti anda yang log masuk: bila setiap log masuk bermula dan kali terakhir digunakan, bila ia tamat tempoh, dan keterangan pelayar (ejen pengguna). Token log masuk itu sendiri disimpan hanya sebagai cincangan.",
        "Cubaan log masuk yang gagal: kiraan bagi setiap akaun log masuk, digunakan untuk menghentikan log masuk buat sementara selepas kegagalan berulang.",
        "Apa yang anda lakukan dalam portal: tarikh yang anda mohon atau batalkan (dengan sebab yang anda berikan), nota anda, maklum balas anda selepas sarapan, dan rekod audit tentang siapa yang mengubah setiap tempahan dan bila.",
        "Statistik lawatan: Cloudflare Web Analytics merekodkan paparan halaman, alamat halaman, serta masa pelayar dan peranti, tanpa kuki.",
      ] },
      { title: "Mengapa kami menggunakannya", items: [
        "Untuk menjalankan program sarapan bersama premis anda: tarikh, pengesahan, pembatalan dan perhentian sarapan dalam kayuhan.",
        "Untuk menghubungi premis tentang tempahannya, termasuk pada hari sarapan.",
        "Untuk memastikan portal selamat: log masuk, log keluar, penukaran kata laluan dan menghalang cubaan gagal yang berulang.",
        "Untuk melihat cara portal digunakan dan memastikan ia berfungsi dengan baik dan pantas.",
        "Asas kami ialah perjanjian antara premis anda dan MicroMobility, serta kepentingan sah kami untuk memastikan perkhidmatan ini selamat.",
      ] },
      { title: "Siapa yang melihatnya", items: [
        "Kakitangan MicroMobility yang menguruskan premis.",
        "Penyedia perkhidmatan kami, hanya untuk menjalankan portal: Supabase (pangkalan data) dan Cloudflare (pengehosan portal dan statistik lawatan).",
        "Penunggang melihat nama premis anda, pautan peta dan tawaran untuk penunggang, tetapi tidak sekali-kali butiran hubungan peribadi atau ID log masuk anda.",
        "Kami tidak menjual data peribadi.",
      ] },
      { title: "Berapa lama kami menyimpannya", items: [
        "Sesi log masuk tamat selepas 30 hari, atau selepas 14 hari tanpa digunakan, dan kemudian dipadamkan apabila anda log masuk pada kali seterusnya, atau lebih awal.",
        "Kiraan cubaan log masuk yang gagal ditetapkan semula selepas log masuk yang berjaya, dan selepas sehari tanpa kegagalan.",
        "Akaun log masuk, butiran hubungan dan rekod tempahan: selagi premis anda bekerjasama dengan MicroMobility, kemudian sehingga 2 tahun untuk rekod kami (dicadangkan, belum disahkan).",
      ] },
      { title: "Hak anda", items: [
        "Di bawah PDPL, anda boleh meminta untuk dimaklumkan cara data anda digunakan, untuk mendapatkan salinannya, supaya ia dibetulkan atau dilengkapkan, dan supaya ia dipadamkan apabila kami tidak lagi memerlukannya.",
        "Anda juga boleh menarik balik persetujuan apabila kami bergantung padanya, dan membuat aduan kepada Pihak Berkuasa Data dan Kecerdasan Buatan Saudi (SDAIA).",
        `Untuk menggunakan mana-mana hak ini, hantar e-mel ke ${MM_EMAIL}. Kami menjawab dalam tempoh 30 hari.`,
      ] },
    ],
    back: "Kembali ke portal",
  },
};

/** Draws the notice into main; signedOut: the way back is the sign-in page. */
export function renderPrivacy(main: HTMLElement, signedOut: boolean): void {
  const n = NOTICE[app.lang];
  clear(main);
  main.append(h("article", { class: "card privacy", "aria-labelledby": "privacy-title", "data-version": PRIVACY_VERSION },
    h("h1", { id: "privacy-title" }, n.title),
    PRIVACY_STATUS === "draft" ? h("p", { class: "note note-warn", role: "note" }, h("span", {}, n.draft)) : null,
    h("p", { class: "lede" }, n.intro),
    ...n.sections.flatMap((s) => [h("h2", {}, s.title), h("ul", { class: "privacy-list" }, ...s.items.map((x) => h("li", {}, x)))]),
    h("p", {}, h("a", { href: signedOut ? "#" : "#calendar", class: "btn btn-ghost btn-small" }, h("span", {}, n.back)))));
}
