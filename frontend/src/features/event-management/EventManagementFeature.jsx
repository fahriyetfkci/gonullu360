import { useState } from "react";
import Navbar from "../../components/Navbar";
import Sidebar from "../../components/Sidebar";
import { useAuth } from "../auth/AuthProvider";
import StkIcon from "../stk/StkIcon";
import StkLayout from "../stk/StkLayout";
import EventForm from "./EventForm";
import SavedEvents from "./SavedEvents";
import "./event-management.css";

// STK başkanı kendi panel düzenini görür. Sayfaya erişimi olan diğer roller kendi menülerinde kalır.
function EventPageLayout({ children }) {
  const { user } = useAuth();
  if (user?.role === "ADMIN") return <StkLayout activePage="events" title="Etkinlik Yönetimi">{children}</StkLayout>;
  return (
    <div className="stk-shell" lang="tr">
      <Sidebar />
      <div className="stk-main">
        <Navbar />
        <main className="stk-content">{children}</main>
      </div>
    </div>
  );
}

export default function EventManagementFeature() {
  const [formOpen, setFormOpen] = useState(false);
  const [notice, setNotice] = useState("");

  function openForm() {
    setNotice("");
    setFormOpen(true);
  }

  function handleSaved(event) {
    setFormOpen(false);
    setNotice(`“${event.name}” etkinliği başarıyla kaydedildi.`);
  }

  return (
    <EventPageLayout>
      <div className="stk-page-head">
        <div>
          <h2>Etkinlik Yönetimi</h2>
          <p>Etkinlikleri planlayın, durumlarını ve katılımcılarını takip edin</p>
        </div>
        {formOpen ? (
          <button type="button" className="stk-btn stk-btn--ghost" onClick={() => setFormOpen(false)}>
            <StkIcon name="chevronLeft" size={17} /> Etkinliklere dön
          </button>
        ) : (
          <button type="button" className="stk-btn" onClick={openForm}>
            <StkIcon name="calendar" size={17} /> Yeni etkinlik
          </button>
        )}
      </div>

      {notice && <div role="alert" className="ev-success">{notice}</div>}
      {formOpen ? <EventForm onSaved={handleSaved} onCancel={() => setFormOpen(false)} /> : <SavedEvents />}
    </EventPageLayout>
  );
}
