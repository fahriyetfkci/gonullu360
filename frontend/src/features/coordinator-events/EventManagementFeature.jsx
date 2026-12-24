import { useState } from "react";
import StkLayout from "../stk/StkLayout";
import EventForm from "./EventForm";
import SavedEvents from "./SavedEvents";
import "./event-management.css";

// Gönüllü Koordinatörü'nün Etkinlik Yönetimi: STK paneli düzeninde açılır. Diğer roller
// features/event-management altındaki sayfayı kullanır.
export default function EventManagementFeature() {
  const [formOpen, setFormOpen] = useState(false);
  const [notice, setNotice] = useState("");

  function openForm() {
    setNotice("");
    setFormOpen(true);
  }

  function handleSaved(event, detailsStored = true) {
    setFormOpen(false);
    setNotice(detailsStored
      ? `“${event.name}” etkinliği başarıyla kaydedildi.`
      : `“${event.name}” etkinliği kaydedildi, ancak tarayıcı ek bilgileri (tür, program akışı, talepler) saklamaya izin vermedi.`);
  }

  const action = formOpen
    ? <button type="button" className="coord-btn" onClick={() => setFormOpen(false)}><span aria-hidden="true">‹&nbsp;</span>Etkinliklere dön</button>
    : <button type="button" className="coord-btn is-primary" onClick={openForm}><span aria-hidden="true">+&nbsp;</span>Yeni etkinlik</button>;

  const content = (
    <div className="cev-page" lang="tr">
      {notice && <p role="alert" className="coord-message is-success">{notice}</p>}
      {formOpen ? <EventForm onSaved={handleSaved} onCancel={() => setFormOpen(false)} /> : <SavedEvents />}
    </div>
  );

  return (
    <StkLayout activePage="events" title="Etkinlik Yönetimi">
      <div className="stk-page-head">
        <div><h2>Etkinlik Yönetimi</h2><p>Etkinlikleri planlayın, durumlarını ve katılımcılarını takip edin</p></div>
        {action}
      </div>
      {content}
    </StkLayout>
  );
}
