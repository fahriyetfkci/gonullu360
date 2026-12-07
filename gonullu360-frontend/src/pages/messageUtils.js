// SMS / e-posta mesajları için ortak yardımcılar.

export const MESSAGE_TEMPLATES = [
  {
    id: "invite",
    label: "Etkinlik daveti",
    subject: "Etkinlik Daveti",
    text: "Merhaba {ad}, {etkinlik} etkinliğimize davetlisiniz. Katılım için gönüllü panelinizden kayıt olabilirsiniz. Sevgiyle.",
  },
  {
    id: "reminder",
    label: "Etkinlik hatırlatma",
    subject: "Etkinlik Hatırlatması",
    text: "Merhaba {ad}, {etkinlik} etkinliğimiz yaklaşıyor. Sizi aramızda görmekten mutluluk duyacağız.",
  },
  {
    id: "thanks",
    label: "Teşekkür",
    subject: "Teşekkür Ederiz",
    text: "Sevgili {ad}, gönüllülüğünüz ve emeğiniz için çok teşekkür ederiz. Desteğinizle daha güçlüyüz!",
  },
  {
    id: "approval",
    label: "Başvuru onayı",
    subject: "Başvurunuz Onaylandı",
    text: "Merhaba {ad}, gönüllü başvurunuz onaylandı. Aramıza hoş geldiniz! Yaklaşan etkinlikleri panelinizden takip edebilirsiniz.",
  },
  {
    id: "announcement",
    label: "Yönetim duyurusu",
    subject: "Yönetim Duyurusu",
    text: "Değerli gönüllümüz {ad}, yönetimimizden önemli bir duyuru: ",
  },
];

// GSM 03.38 temel karakter seti (Türkçe karakterler bu sete dahil değildir).
const GSM_CHARS =
  "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà";
const GSM_EXTENDED = "^{}\\[~]|€";

export function analyzeSms(text) {
  const chars = [...text];
  const isUnicode = chars.some((char) => !GSM_CHARS.includes(char) && !GSM_EXTENDED.includes(char));
  const length = isUnicode
    ? chars.length
    : chars.reduce((total, char) => total + (GSM_EXTENDED.includes(char) ? 2 : 1), 0);
  const single = isUnicode ? 70 : 160;
  const multi = isUnicode ? 67 : 153;
  const segments = length === 0 ? 0 : length <= single ? 1 : Math.ceil(length / multi);
  return {
    length,
    segments,
    isUnicode,
    charset: isUnicode ? "Türkçe / özel karakter seti" : "Standart karakter seti",
  };
}

export function personalize(text, values = {}) {
  return text
    .replaceAll("{ad}", values.firstName || "Ayşe")
    .replaceAll("{soyad}", values.lastName || "Yılmaz")
    .replaceAll("{etkinlik}", values.eventName || "Fidan Dikim Günü");
}
