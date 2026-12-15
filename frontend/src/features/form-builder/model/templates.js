import { createField, createId } from "./form.schema";

const question = (type, label, extra = {}) => ({ ...createField(type), label, ...extra });
const required = { required: true };

const templates = [
  {
    id: "blank", icon: "plus", name: "Boş form", note: "Sıfırdan başlayın",
    build: () => ({ title: "", description: "", fields: [] }),
  },
  {
    id: "application", icon: "people", name: "Gönüllü başvurusu", note: "6 soru",
    build: () => ({
      title: "Gönüllü Başvuru Formu", description: "Ekibimize katılmak için bilgilerinizi bırakın, sizi arayalım.",
      fields: [
        question("full_name", "Ad Soyad", required), question("phone", "Telefon", required), question("email", "E-posta"),
        question("multiple_choice", "Hangi alanda gönüllü olmak istersiniz?", { ...required, options: ["Eğitim", "Saha çalışması", "Medya ve tasarım", "Organizasyon"] }),
        question("long_text", "Neden gönüllü olmak istiyorsunuz?"), question("file", "Özgeçmiş"),
      ],
    }),
  },
  {
    id: "event", icon: "calendar", name: "Etkinlik kaydı", note: "5 soru",
    build: () => ({
      title: "Etkinlik Kayıt Formu", description: "Katılımınızı planlayabilmemiz için formu doldurun.",
      fields: [
        question("full_name", "Ad Soyad", required), question("phone", "Telefon", required),
        question("multiple_choice", "Ulaşımı nasıl sağlayacaksınız?", { options: ["Kendim geleceğim", "Servis istiyorum"] }),
        question("multiple_choice", "Tişört bedeniniz", { options: ["S", "M", "L", "XL"] }),
        question("long_text", "Bilmemiz gereken bir sağlık durumu var mı?", { description: "Alerji, kullandığınız ilaç gibi." }),
      ],
    }),
  },
  {
    id: "feedback", icon: "choice", name: "Memnuniyet anketi", note: "4 soru",
    build: () => ({
      title: "Memnuniyet Anketi", description: "Görüşleriniz bir sonraki çalışmamızı şekillendirecek.",
      fields: [
        question("multiple_choice", "Genel olarak ne kadar memnun kaldınız?", { ...required, options: ["Çok memnunum", "Memnunum", "Kararsızım", "Memnun değilim"] }),
        question("multiple_choice", "Tekrar katılmak ister misiniz?", { options: ["Evet", "Belki", "Hayır"] }),
        question("long_text", "En çok neyi beğendiniz?"), question("long_text", "Neyi daha iyi yapabiliriz?"),
      ],
    }),
  },
];

function buildTemplate(template) {
  const { title, description, fields } = template.build();
  return { schemaVersion: 1, id: createId("form"), title, description, sections: [{ id: createId("section"), title: "", fields }] };
}

export { buildTemplate, templates };
