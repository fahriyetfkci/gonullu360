import React, { useEffect, useState } from "react";
import MenuIcon from "./MenuIcon";
import { countApplications, getEventOverview, getNotifications } from "../services/api";
import { getDataUploads, getReportTasks, isReportOverdue, STORE_CHANGE_EVENT } from "../services/localStore";

const TONES = {
  blue: { background: "#eaf0ff", color: "#4f6bdc" },
  orange: { background: "#fff3e0", color: "#e08a00" },
  green: { background: "#e5f7ef", color: "#059669" },
  teal: { background: "#e3f4f1", color: "#0f8f7a" },
  gray: { background: "#f0f2f5", color: "#6b7280" },
};

function readLocalCounts() {
  const tasks = getReportTasks().filter((task) => task.status === "todo");
  const uploadsPending = getDataUploads().filter((item) => item.status === "pending").length;
  const reportsPending = getReportTasks().filter((task) => task.status === "pending").length;
  return {
    todoReports: tasks.length,
    overdueReports: tasks.filter(isReportOverdue).length,
    awaitingApproval: uploadsPending + reportsPending,
  };
}

export default function PendingTasks() {
  const [applications, setApplications] = useState(null);
  const [upcomingEvents, setUpcomingEvents] = useState(null);
  const [unread, setUnread] = useState(null);
  const [local, setLocal] = useState(readLocalCounts);

  useEffect(() => {
    let active = true;
    // Toplam ve incelemedeki başvuru sayıları sunucudan ayrı ayrı alınır (ilk 100 kayıtla sınırlı değildir).
    Promise.all([countApplications(), countApplications("İşlem Bekliyor")])
      .then(([total, pending]) => {
        if (active) setApplications({ total, pending });
      })
      .catch(() => active && setApplications({ total: 0, pending: 0 }));
    getEventOverview()
      .then((data) => active && setUpcomingEvents(data?.upcomingEvents ?? 0))
      .catch(() => active && setUpcomingEvents(0));
    getNotifications(1, 50)
      .then((data) => active && setUnread(data?.unreadCount ?? (data?.notifications || []).filter((item) => item.read === 0).length))
      .catch(() => active && setUnread(0));

    const refresh = () => setLocal(readLocalCounts());
    window.addEventListener(STORE_CHANGE_EVENT, refresh);
    return () => { active = false; window.removeEventListener(STORE_CHANGE_EVENT, refresh); };
  }, []);

  const items = [
    {
      icon: "inbox",
      tone: "blue",
      hash: "applications",
      content: applications
        ? <><b>{applications.total}</b> başvuru, <b>{applications.pending}</b> incelemede</>
        : "Başvurular yükleniyor…",
    },
    {
      icon: "clipboard",
      tone: "orange",
      hash: "data-entry/records",
      content: <>
        <b>{local.todoReports}</b> girilecek rapor
        {local.overdueReports > 0 && <span style={{ color: "#d64545" }}> · {local.overdueReports} gecikmiş</span>}
      </>,
    },
    {
      icon: "check",
      tone: "green",
      hash: "data-entry/records",
      tab: "pending",
      content: <><b>{local.awaitingApproval}</b> veri girişi onay bekliyor</>,
    },
    {
      icon: "calendar",
      tone: "teal",
      hash: "events",
      content: upcomingEvents === null ? "Etkinlikler yükleniyor…" : <><b>{upcomingEvents}</b> yaklaşan etkinlik</>,
    },
    {
      icon: "bell",
      tone: "gray",
      hash: "notifications",
      content: unread === null ? "Bildirimler yükleniyor…" : <><b>{unread}</b> okunmamış bildirim</>,
    },
  ];

  return (
    <div
      style={{
        backgroundColor: "#fff",
        borderRadius: 12,
        padding: "20px 20px 14px",
        boxShadow: "0 2px 8px rgba(0,0,0,0.06)",
        height: "100%",
        boxSizing: "border-box",
      }}
    >
      <p style={{ margin: 0, color: "#333", fontWeight: 600, fontSize: 14 }}>Bekleyen İşler</p>
      <span style={{ color: "#999", fontSize: 11 }}>Sizin onayınızı ya da girişinizi bekleyenler</span>

      <div style={{ marginTop: 14, display: "flex", flexDirection: "column", gap: 4 }}>
        {items.map((item, index) => (
          <button
            key={index}
            type="button"
            onClick={() => {
              if (item.tab) sessionStorage.setItem("gonullu360.data-records.tab", item.tab);
              else if (item.hash === "data-entry/records") sessionStorage.setItem("gonullu360.data-records.tab", "todo");
              window.location.hash = item.hash;
            }}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              width: "100%",
              padding: "9px 8px",
              border: "none",
              borderRadius: 9,
              backgroundColor: "transparent",
              color: "#374151",
              fontFamily: "inherit",
              fontSize: 13,
              textAlign: "left",
              cursor: "pointer",
            }}
            onMouseEnter={(event) => { event.currentTarget.style.backgroundColor = "#f7f9fa"; }}
            onMouseLeave={(event) => { event.currentTarget.style.backgroundColor = "transparent"; }}
          >
            <span
              style={{
                width: 32,
                height: 32,
                borderRadius: 8,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
                ...TONES[item.tone],
              }}
            >
              <MenuIcon name={item.icon} size={16} />
            </span>
            <span style={{ flex: 1, minWidth: 0 }}>{item.content}</span>
            <MenuIcon name="chevronRight" size={15} style={{ color: "#b0b7c0" }} />
          </button>
        ))}
      </div>
    </div>
  );
}
