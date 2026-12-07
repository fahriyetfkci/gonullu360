import React, { useEffect, useState } from "react";
import G360PageShell from "../components/G360PageShell";
import MenuIcon from "../components/MenuIcon";
import { getAccountProfile, getMessageProviders, getMessageRecipients, getVolunteers } from "../services/api";
import { errorMessage, getSentMessages, refreshSentMessages, sendMessage, STORE_CHANGE_EVENT } from "../services/localStore";
import { analyzeSms, MESSAGE_TEMPLATES, personalize } from "./messageUtils";
import "./CommunicationPage.css";

const RECIPIENT_OPTIONS = [
  { value: "all", label: "Tüm gönüllüler" },
  { value: "city", label: "Belirli bir şehirdeki gönüllüler" },
  { value: "applicants", label: "İncelemedeki başvuru sahipleri" },
];

const STATUS_TONES = {
  SCHEDULED: "g360-badge--info",
  QUEUED: "g360-badge--info",
  SENDING: "g360-badge--info",
  SENT: "g360-badge--success",
  PARTIAL: "g360-badge--warning",
  FAILED: "g360-badge--danger",
  LOGGED: "g360-badge--muted",
};

const formatDateTime = (value) =>
  value ? new Date(value).toLocaleString("tr-TR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";

export default function CommunicationPage() {
  const [channel, setChannel] = useState("sms");
  const [recipientType, setRecipientType] = useState("all");
  const [city, setCity] = useState("");
  const [cities, setCities] = useState([]);
  const [onlyActive, setOnlyActive] = useState(true);
  const [templateId, setTemplateId] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [scheduled, setScheduled] = useState(false);
  const [scheduledAt, setScheduledAt] = useState("");
  const [recipientInfo, setRecipientInfo] = useState({ count: 0, withPhone: 0, withEmail: 0 });
  const [providers, setProviders] = useState(null);
  const [orgName, setOrgName] = useState("GÖNÜLLÜ360");
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [history, setHistory] = useState(() => getSentMessages());

  useEffect(() => {
    const refresh = () => setHistory(getSentMessages());
    window.addEventListener(STORE_CHANGE_EVENT, refresh);
    return () => window.removeEventListener(STORE_CHANGE_EVENT, refresh);
  }, []);

  useEffect(() => {
    let active = true;
    getVolunteers({ page: 1, limit: 1 })
      .then((data) => { if (active) setCities(data?.filterOptions?.cities || []); })
      .catch(() => {});
    getMessageProviders()
      .then((data) => { if (active) setProviders(data); })
      .catch(() => {});
    getAccountProfile()
      .then((data) => { if (active && (data?.organization?.name || data?.name)) setOrgName((data.organization?.name || data.name).toLocaleUpperCase("tr-TR")); })
      .catch(() => {});
    refreshSentMessages();
    return () => { active = false; };
  }, []);

  // Seçilen alıcı grubundaki kişi sayısı sunucudan alınır.
  useEffect(() => {
    if (recipientType === "city" && !city) { setRecipientInfo({ count: 0, withPhone: 0, withEmail: 0 }); return undefined; }
    let active = true;
    getMessageRecipients({ type: recipientType, city: recipientType === "city" ? city : undefined, onlyActive: recipientType === "applicants" ? false : onlyActive })
      .then((data) => { if (active) setRecipientInfo(data); })
      .catch(() => { if (active) setRecipientInfo({ count: 0, withPhone: 0, withEmail: 0 }); });
    return () => { active = false; };
  }, [recipientType, city, onlyActive]);

  const recipientCount = recipientInfo.count;
  const reachableCount = channel === "sms" ? recipientInfo.withPhone : recipientInfo.withEmail;
  const providerReady = providers ? providers[channel] : null;

  const sms = analyzeSms(message);
  // SMS yalnızca telefonu kayıtlı kişilere gider; toplam buna göre hesaplanır.
  const totalSms = sms.segments * reachableCount;
  const preview = personalize(message);

  const applyTemplate = (template) => {
    setTemplateId(template.id);
    setMessage(template.text);
    setSubject(template.subject);
  };

  const send = async () => {
    setFeedback(null);
    if (!message.trim()) return setFeedback({ type: "error", text: "Lütfen bir mesaj yazın." });
    if (channel === "email" && !subject.trim()) return setFeedback({ type: "error", text: "E-posta için konu girin." });
    if (recipientType === "city" && !city) return setFeedback({ type: "error", text: "Lütfen bir şehir seçin." });
    if (!recipientCount) return setFeedback({ type: "error", text: "Seçilen alıcı grubunda kişi bulunmuyor." });
    if (scheduled && (!scheduledAt || new Date(scheduledAt).getTime() <= Date.now())) {
      return setFeedback({ type: "error", text: "İleri tarihli gönderim için gelecekte bir tarih seçin." });
    }

    setSending(true);
    try {
      await sendMessage({
        channel,
        recipients: { type: recipientType, city: recipientType === "city" ? city : undefined, onlyActive: recipientType === "applicants" ? false : onlyActive },
        subject: channel === "email" ? subject.trim() : null,
        message: message.trim(),
        smsCount: channel === "sms" ? totalSms : 0,
        scheduledAt: scheduled ? new Date(scheduledAt).toISOString() : null,
      });
      const channelLabel = channel === "sms" ? "SMS" : "E-posta";
      setFeedback({
        type: "success",
        text: scheduled
          ? `Gönderim ${formatDateTime(scheduledAt)} için planlandı.`
          : providerReady
            ? `${recipientCount} kişiye ${channelLabel} gönderimi başlatıldı. Sonuç gönderim geçmişinde görünecek.`
            : `${channelLabel} sağlayıcısı tanımlı olmadığı için gönderim yalnızca kayıt altına alındı.`,
      });
      setMessage("");
      setSubject("");
      setTemplateId("");
      setScheduled(false);
      setScheduledAt("");
    } catch (error) {
      setFeedback({ type: "error", text: errorMessage(error, "Gönderim başlatılamadı.") });
    } finally {
      setSending(false);
    }
  };

  return (
    <G360PageShell title="Bildirim ve İletişim" subtitle="Gönüllülerinize SMS veya e-posta ile toplu mesaj gönderin">
      <div className="comm-layout">
        <section className="g360-card comm-form">
          {feedback && <div className={`g360-alert g360-alert--${feedback.type}`} role="status">{feedback.text}</div>}

          <div className="g360-field">
            <span>Kanal</span>
            <div className="g360-segment comm-channel">
              <button type="button" className={channel === "sms" ? "active" : ""} onClick={() => setChannel("sms")}><MenuIcon name="message" size={15} />SMS</button>
              <button type="button" className={channel === "email" ? "active" : ""} onClick={() => setChannel("email")}><MenuIcon name="mail" size={15} />E-posta</button>
            </div>
          </div>

          <label className="g360-field">
            <span>Alıcılar</span>
            <select className="g360-select comm-narrow" value={recipientType} onChange={(event) => setRecipientType(event.target.value)}>
              {RECIPIENT_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>

          {recipientType === "city" && (
            <label className="g360-field">
              <span>Şehir</span>
              <select className="g360-select comm-narrow" value={city} onChange={(event) => setCity(event.target.value)}>
                <option value="">Şehir seçin</option>
                {cities.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </label>
          )}

          {recipientType === "all" && (
            <label className="g360-switch">
              <input type="checkbox" checked={onlyActive} onChange={(event) => setOnlyActive(event.target.checked)} />
              <i />
              Yalnızca aktif gönüllüler
            </label>
          )}

          <div className="g360-field">
            <span>Şablon</span>
            <div className="g360-chips">
              {MESSAGE_TEMPLATES.map((template) => (
                <button key={template.id} type="button" className={`g360-chip ${templateId === template.id ? "active" : ""}`} onClick={() => applyTemplate(template)}>
                  {template.label}
                </button>
              ))}
            </div>
          </div>

          {channel === "email" && (
            <label className="g360-field">
              <span>Konu</span>
              <input className="g360-input" value={subject} onChange={(event) => setSubject(event.target.value)} placeholder="E-posta konusu" />
            </label>
          )}

          <label className="g360-field">
            <span>Mesaj</span>
            <textarea className="g360-textarea" rows={5} value={message} onChange={(event) => { setMessage(event.target.value); setTemplateId(""); }} placeholder="Mesajınızı yazın" />
            <small className="comm-hint">Kişiselleştirme: {"{ad}"} {"{soyad}"} {"{etkinlik}"}</small>
          </label>

          {channel === "sms" ? (
            <div className="comm-meter">
              <span>{sms.length} karakter</span>
              <span>{sms.segments} SMS / kişi</span>
              <span>{sms.charset}</span>
              <strong>Toplam ≈ {totalSms.toLocaleString("tr-TR")} SMS</strong>
            </div>
          ) : (
            <div className="comm-meter"><span>{message.length} karakter</span><strong>{reachableCount.toLocaleString("tr-TR")} e-posta</strong></div>
          )}

          <label className="g360-switch">
            <input type="checkbox" checked={scheduled} onChange={(event) => setScheduled(event.target.checked)} />
            <i />
            İleri tarihte gönder
          </label>
          {scheduled && (
            <input className="g360-input comm-narrow" type="datetime-local" value={scheduledAt} onChange={(event) => setScheduledAt(event.target.value)} aria-label="Gönderim tarihi" />
          )}

          <div className="comm-footer">
            <span>
              {recipientCount.toLocaleString("tr-TR")} kişi seçildi · {reachableCount.toLocaleString("tr-TR")} kişinin {channel === "sms" ? "telefonu" : "e-postası"} kayıtlı
            </span>
            <button type="button" className="g360-btn g360-btn--primary" disabled={sending} onClick={send}>
              <MenuIcon name="send" size={15} />{sending ? "Gönderiliyor…" : scheduled ? "Planla" : "Gönder"}
            </button>
          </div>
        </section>

        <aside className="comm-side">
          <section className="g360-card">
            <h2>Önizleme</h2>
            <p className="g360-card-sub">{channel === "sms" ? "Örnek kişi için" : "E-posta görünümü"}</p>
            {channel === "sms" ? (
              <div className="comm-phone">
                <div className="comm-phone-head">{orgName}</div>
                <div className={`comm-bubble ${preview ? "" : "empty"}`}>{preview || "Mesaj metni burada görünecek."}</div>
              </div>
            ) : (
              <div className="comm-mail">
                <div className="comm-mail-row"><small>Kimden</small><span>{orgName}</span></div>
                <div className="comm-mail-row"><small>Konu</small><strong>{subject || "Konu girilmedi"}</strong></div>
                <p className={preview ? "" : "empty"}>{preview || "Mesaj metni burada görünecek."}</p>
              </div>
            )}
          </section>
          <div className="comm-info">
            <MenuIcon name="bell" size={16} />
            <p>
              Gönderimler kurumunuzun SMS ve e-posta sağlayıcısı üzerinden iletilir.{" "}
              {providers && (
                <>
                  SMS sağlayıcısı: <b>{providers.sms ? "tanımlı" : "tanımlı değil"}</b> · E-posta (SMTP): <b>{providers.email ? "tanımlı" : "tanımlı değil"}</b>.{" "}
                  {(!providers.sms || !providers.email) && "Tanımlı olmayan kanaldaki gönderimler yalnızca kayıt altına alınır; ayarlar sunucunun .env dosyasından yapılır."}
                </>
              )}
            </p>
          </div>
        </aside>
      </div>

      <section className="g360-card" style={{ marginTop: 16 }}>
        <div className="g360-card-head"><div><h2>Gönderim Geçmişi</h2><p className="g360-card-sub">Son gönderilen ve planlanan mesajlar</p></div></div>
        {history.length === 0 ? (
          <div className="g360-empty">Henüz gönderim yapılmadı.</div>
        ) : (
          <div className="g360-table-wrap">
            <table className="g360-table">
              <thead><tr><th>Tarih</th><th>Kanal</th><th>Alıcılar</th><th>Mesaj</th><th>Sonuç</th><th>Durum</th></tr></thead>
              <tbody>
                {history.slice(0, 20).map((item) => (
                  <tr key={item.id}>
                    <td style={{ whiteSpace: "nowrap" }}>{formatDateTime(item.scheduledAt || item.createdAt)}</td>
                    <td>{item.channel === "sms" ? "SMS" : "E-posta"}</td>
                    <td>{item.recipients} · {item.recipientCount}</td>
                    <td style={{ maxWidth: 360, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={item.message}>{item.subject ? <strong>{item.subject}: </strong> : null}{item.message}</td>
                    <td style={{ whiteSpace: "nowrap", color: "#6b7280" }} title={item.error || ""}>
                      {["SENT", "PARTIAL", "FAILED"].includes(item.statusCode) ? `${item.deliveredCount} başarılı · ${item.failedCount} başarısız` : "—"}
                    </td>
                    <td><span className={`g360-badge ${STATUS_TONES[item.statusCode] || "g360-badge--muted"}`} title={item.error || ""}>{item.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </G360PageShell>
  );
}
