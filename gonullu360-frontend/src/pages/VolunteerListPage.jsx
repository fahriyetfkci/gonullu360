import React, { useEffect, useState } from "react";
import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";
import MenuIcon from "../components/MenuIcon";
import "./VolunteerListPage.css";
import "./VolunteerPagination.css";
import { deleteVolunteer, getStoredUser, getVolunteer, getVolunteerProfile, getVolunteers } from "../services/api";
import { CreateVolunteerDialog, EditVolunteerDialog } from "../components/VolunteerActionDialogs";
import VolunteerMapView from "./VolunteerMapView";

const PAGE_SIZE = 10;
const EDUCATION_LEVELS = ["Lise", "Ön Lisans", "Lisans", "Yüksek Lisans"];
const AGE_RANGES = ["17-25", "26-35", "36-45", "46+"];

export default function VolunteerListPage() {
  const sessionUser = getStoredUser();
  const normalizedRole = String(sessionUser?.role || "").trim().toUpperCase();
  const isAdmin = normalizedRole === "ADMIN" || normalizedRole === "YÖNETİCİ";
  const isProvinceManager = normalizedRole === "IL_SORUMLUSU" || normalizedRole === "İL SORUMLUSU";
  const canManage = isAdmin || isProvinceManager;
  // Harita yalnızca ADMIN için ayrı sayfa; IL_SORUMLUSU ve diğer roller listeye sabitlenir.
  const activeView = isAdmin && window.location.hash === "#volunteers/map" ? "map" : "list";

  const [volunteerData, setVolunteerData] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [scopeName, setScopeName] = useState("");
  const [cityOptions, setCityOptions] = useState([]);
  const [page, setPage] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [editVolunteer, setEditVolunteer] = useState(null);
  const [actionError, setActionError] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [activeMenuId, setActiveMenuId] = useState(null);
  const [menuPosition, setMenuPosition] = useState(null);

  useEffect(() => {
    sessionStorage.setItem("volunteerActiveView", activeView);
  }, [activeView]);

  useEffect(() => {
    const clearVolunteerLocationWhenLeaving = () => {
      const destination = window.location.hash.replace("#", "");
      if (destination === "volunteers") return;
      sessionStorage.removeItem("volunteerActiveView");
      sessionStorage.removeItem("volunteerMapFocusedCity");
    };
    window.addEventListener("hashchange", clearVolunteerLocationWhenLeaving);
    return () => window.removeEventListener("hashchange", clearVolunteerLocationWhenLeaving);
  }, []);

  useEffect(() => {
    if (activeMenuId === null) return undefined;
    const closeActionMenu = () => {
      setActiveMenuId(null);
      setMenuPosition(null);
    };
    window.addEventListener("scroll", closeActionMenu, true);
    window.addEventListener("resize", closeActionMenu);
    return () => {
      window.removeEventListener("scroll", closeActionMenu, true);
      window.removeEventListener("resize", closeActionMenu);
    };
  }, [activeMenuId]);

  const [searchText, setSearchText] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedCity, setSelectedCity] = useState("");
  const [selectedGender, setSelectedGender] = useState("");
  const [selectedAgeRange, setSelectedAgeRange] = useState("");
  const [selectedStatus, setSelectedStatus] = useState("");
  const [selectedEducation, setSelectedEducation] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [sortField, setSortField] = useState("applicationDate");
  const [sortDirection, setSortDirection] = useState("desc");

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchText.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchText]);

  useEffect(() => {
    if (!canManage) {
      setLoading(false);
      setLoadError("Bu sayfaya erişim yetkiniz bulunmuyor.");
      return undefined;
    }
    let active = true;
    setLoading(true);
    setLoadError("");
    // Sunucu IL_SORUMLUSU için organizasyon ve il kapsamını zorunlu uygular.
    getVolunteers({
      search: debouncedSearch,
      city: selectedCity,
      gender: selectedGender,
      ageRange: selectedAgeRange,
      status: selectedStatus,
      education: selectedEducation,
      startDate,
      endDate,
      sortField,
      sortDirection,
      page,
      limit: PAGE_SIZE,
    })
      .then((data) => {
        if (!active) return;
        const mapped = (data?.volunteers || []).map((v) => {
          const isActive = Number(v.active) === 1 || v.active === true;
          return {
            key: `volunteer_${v.id}`,
            id: v.id,
            fullName: v.name,
            volunteerCode: v.volunteerCode || `#${String(v.id).padStart(5, '0')}`,
            birthDate: v.birthDate,
            age: v.age,
            phone: v.phone,
            email: v.email,
            provinceName: v.provinceName,
            city: v.city,
            district: v.district,
            educationLevel: v.education,
            applicationDate: v.date || v.createdAt,
            eventCount: Number(v.eventCount || 0),
            totalAttendanceHours: Number(v.totalAttendanceHours || 0),
            active: isActive,
            status: isActive ? "Aktif Gönüllü" : "Pasif Gönüllü",
          };
        });
        setVolunteerData(mapped);
        setTotalCount(Number(data?.pagination?.total || 0));
        setScopeName(data?.scope?.provinceName || "");
        setCityOptions(Array.isArray(data?.filterOptions?.cities) ? data.filterOptions.cities : []);
      })
      .catch(() => {
        if (!active) return;
        setVolunteerData([]);
        setTotalCount(0);
        setLoadError("Gönüllü listesi yüklenemedi.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [debouncedSearch, selectedCity, selectedGender, selectedAgeRange, selectedStatus, selectedEducation, startDate, endDate, sortField, sortDirection, page, refreshKey, canManage]);

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const clearFilters = () => {
    setSearchText("");
    setDebouncedSearch("");
    setSelectedCity("");
    setSelectedGender("");
    setSelectedAgeRange("");
    setSelectedStatus("");
    setSelectedEducation("");
    setStartDate("");
    setEndDate("");
    setSortField("applicationDate");
    setSortDirection("desc");
    setPage(1);
    setActiveMenuId(null);
    setMenuPosition(null);
  };

  const handleSort = (fieldName) => {
    if (sortField === fieldName) {
      setSortDirection((current) => (current === "asc" ? "desc" : "asc"));
    } else {
      setSortField(fieldName);
      setSortDirection("asc");
    }
    setPage(1);
    setActiveMenuId(null);
  };

  const getSortIcon = (fieldName) => {
    if (sortField !== fieldName) return "↕";
    return sortDirection === "asc" ? "↑" : "↓";
  };

  const getStatusClass = (status) => {
    if (status === "Aktif Gönüllü") return "status-badge status-active";
    if (status === "Reddedildi") return "status-badge status-rejected";
    return "status-badge status-pending";
  };

  const formatDate = (dateValue) => {
    if (!dateValue) return "—";
    const [year, month, day] = String(dateValue).slice(0, 10).split("-");
    if (!year || !month || !day) return String(dateValue);
    return `${day}.${month}.${year}`;
  };

  const getInitials = (fullName = "") => fullName
    .split(" ")
    .filter(Boolean)
    .map((word) => word.charAt(0))
    .join("")
    .slice(0, 2)
    .toLocaleUpperCase("tr-TR");

  const openEditDialog = async (volunteer) => {
    setActiveMenuId(null);
    setMenuPosition(null);
    setActionError("");
    try {
      const [detail, profile] = await Promise.all([
        getVolunteer(volunteer.id),
        getVolunteerProfile(volunteer.id),
      ]);
      setEditVolunteer({
        ...detail,
        birthDate: profile?.birthDate ? String(profile.birthDate).slice(0, 10) : "",
        department: profile?.department || "",
        phone: profile?.contact?.phone || detail?.phone || "",
        email: profile?.contact?.email || detail?.email || "",
        contact: profile?.contact || {},
      });
    } catch {
      setActionError("Gönüllü bilgileri yüklenemedi.");
    }
  };

  const handleDeleteVolunteer = async (volunteer) => {
    if (!isAdmin) return;
    setActiveMenuId(null);
    setMenuPosition(null);
    if (!window.confirm(`"${volunteer.fullName}" kaydını silmek istediğinize emin misiniz?`)) return;
    setActionError("");
    try {
      await deleteVolunteer(volunteer.id);
      setRefreshKey((key) => key + 1);
    } catch (requestError) {
      setActionError(requestError.response?.status === 401 || requestError.response?.status === 403
        ? "Gönüllü silmek için yönetici yetkisi gerekiyor."
        : requestError.response?.data?.error || "Gönüllü silinemedi.");
    }
  };

  const handleAction = (actionName, volunteer) => {
    if (actionName === "Detayları Gör" && volunteer.id) {
      localStorage.setItem("selectedVolunteerId", String(volunteer.id));
      window.location.hash = `profile/${volunteer.id}`;
    }
    setActiveMenuId(null);
    setMenuPosition(null);
  };

  if (activeView === "map") {
    return (
      <div className="volunteer-page" onClick={() => setActiveMenuId(null)}>
        <Sidebar />
        <div className="volunteer-content">
          <Navbar />
          <main className="volunteer-main">
            <div className="volunteer-view-panel volunteer-view-panel-map"><VolunteerMapView /></div>
          </main>
        </div>
      </div>
    );
  }

  const scopeLabel = isProvinceManager ? (scopeName || sessionUser?.provinceName || "İl") : "Tüm organizasyon";
  const showEmptyState = !loading && volunteerData.length === 0 && !loadError;

  return (
    <div className="volunteer-page" onClick={() => { setActiveMenuId(null); setMenuPosition(null); }}>
      <Sidebar />
      <div className="volunteer-content">
        <Navbar />
        <main className="volunteer-main">
          <h1>Gönüllü Listesi</h1>
          {loadError && <p className="volunteer-alert" role="alert">{loadError}</p>}
          {actionError && <p className="volunteer-alert" role="alert">{actionError}</p>}
          {loading && <p className="volunteer-loading" role="status">Gönüllüler yükleniyor…</p>}

          <section className="hero-card">
            <p>
              Gönüllü başvurularını inceleyebilir, filtreleyebilir ve
              yönetebilirsiniz.
              {isProvinceManager && (
                <span className="hero-scope"> Kapsamınız: {scopeLabel} · {totalCount} kayıt</span>
              )}
            </p>

            <div className="volunteer-toolbar">
              <button
                className="filter-button"
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  setShowFilters(!showFilters);
                  setActiveMenuId(null);
                }}
              >
                {showFilters ? "Filtreyi Gizle" : "Filtrele"}
              </button>

              <div className="search-box">
                <span className="search-icon"><MenuIcon name="search" size={18} /></span>
                <input
                  type="text"
                  aria-label="Gönüllü ara"
                  placeholder="İsim, eğitim veya durum ara..."
                  value={searchText}
                  onChange={(event) => {
                    setSearchText(event.target.value);
                    setPage(1);
                    setActiveMenuId(null);
                  }}
                />
              </div>
            </div>
          </section>

          {showFilters && (
            <section className="filter-panel">
              <div className="filter-group">
                <label htmlFor="status-filter">Başvuru Durumu</label>
                <select
                  id="status-filter"
                  aria-label="Durum"
                  value={selectedStatus}
                  onChange={(event) => {
                    setSelectedStatus(event.target.value);
                    setPage(1);
                    setActiveMenuId(null);
                  }}
                >
                  <option value="">Tümü</option>
                  <option value="Aktif Gönüllü">Aktif Gönüllü</option>
                  <option value="Pasif Gönüllü">Pasif Gönüllü</option>
                </select>
              </div>

              <div className="filter-group">
                <label htmlFor="education-filter">Eğitim Düzeyi</label>
                <select
                  id="education-filter"
                  aria-label="Eğitim Düzeyi"
                  value={selectedEducation}
                  onChange={(event) => {
                    setSelectedEducation(event.target.value);
                    setPage(1);
                    setActiveMenuId(null);
                  }}
                >
                  <option value="">Tümü</option>
                  {EDUCATION_LEVELS.map((level) => <option key={level} value={level}>{level}</option>)}
                </select>
              </div>

              <div className="filter-group">
                <label htmlFor="start-date">Başlangıç Tarihi</label>
                <input
                  id="start-date"
                  type="date"
                  value={startDate}
                  onChange={(event) => {
                    setStartDate(event.target.value);
                    setPage(1);
                    setActiveMenuId(null);
                  }}
                />
              </div>

              <div className="filter-group">
                <label htmlFor="end-date">Bitiş Tarihi</label>
                <input
                  id="end-date"
                  type="date"
                  value={endDate}
                  onChange={(event) => {
                    setEndDate(event.target.value);
                    setPage(1);
                    setActiveMenuId(null);
                  }}
                />
              </div>

              <div className="filter-group">
                <label htmlFor="city-filter">İl</label>
                <select
                  id="city-filter"
                  aria-label="İl"
                  value={selectedCity}
                  onChange={(event) => {
                    setSelectedCity(event.target.value);
                    setPage(1);
                    setActiveMenuId(null);
                  }}
                >
                  <option value="">Tüm iller</option>
                  {cityOptions.map((city) => <option key={city} value={city}>{city}</option>)}
                </select>
              </div>

              <div className="filter-group">
                <label htmlFor="gender-filter">Cinsiyet</label>
                <select
                  id="gender-filter"
                  aria-label="Cinsiyet"
                  value={selectedGender}
                  onChange={(event) => {
                    setSelectedGender(event.target.value);
                    setPage(1);
                    setActiveMenuId(null);
                  }}
                >
                  <option value="">Tümü</option>
                  <option value="Kadın">Kadın</option>
                  <option value="Erkek">Erkek</option>
                </select>
              </div>

              <div className="filter-group">
                <label htmlFor="age-filter">Yaş Aralığı</label>
                <select
                  id="age-filter"
                  aria-label="Yaş aralığı"
                  value={selectedAgeRange}
                  onChange={(event) => {
                    setSelectedAgeRange(event.target.value);
                    setPage(1);
                    setActiveMenuId(null);
                  }}
                >
                  <option value="">Tümü</option>
                  {AGE_RANGES.map((range) => <option key={range} value={range}>{range}</option>)}
                </select>
              </div>

              <div className="filter-group">
                <label htmlFor="sort-filter">Sıralama</label>
                <select
                  id="sort-filter"
                  aria-label="Sıralama"
                  value={sortField === "fullName" ? "name" : ""}
                  onChange={(event) => {
                    if (event.target.value === "name") {
                      setSortField("fullName");
                      setSortDirection("asc");
                    } else {
                      setSortField("applicationDate");
                      setSortDirection("desc");
                    }
                    setPage(1);
                    setActiveMenuId(null);
                  }}
                >
                  <option value="">Sırala: En yeni</option>
                  <option value="name">Sırala: A → Z</option>
                </select>
              </div>

              <div className="filter-actions">
                <button className="clear-filter-button" type="button" onClick={clearFilters}>Temizle</button>
                <button
                  className="apply-filter-button"
                  type="button"
                  onClick={() => {
                    setShowFilters(false);
                    setActiveMenuId(null);
                  }}
                >
                  Filtreleri Uygula
                </button>
              </div>
            </section>
          )}

          <section className="volunteer-table-card">
            <div className="table-header-area">
              <div>
                <h2>Gönüllüler</h2>
                <p>Toplam {totalCount} gönüllü gösteriliyor.</p>
              </div>
              <div className="table-header-actions">
                {canManage && (
                  <button
                    className="create-volunteer-button"
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      setActionError("");
                      setCreateOpen(true);
                      setActiveMenuId(null);
                    }}
                  >
                    + Yeni Gönüllü
                  </button>
                )}
                {!showEmptyState && (
                  <button className="table-clear-button" type="button" onClick={clearFilters}>Filtreleri Temizle</button>
                )}
              </div>
            </div>

            <div>
              <div className="table-wrapper data-table">
                <table className="volunteer-table">
                  <thead>
                    <tr>
                      <th aria-sort={sortField === "fullName" ? (sortDirection === "asc" ? "ascending" : "descending") : "none"}>
                        <button type="button" className="volunteer-sort-button" onClick={() => handleSort("fullName")} title="Ad soyada göre sırala">
                          Adı Soyadı {getSortIcon("fullName")}
                        </button>
                      </th>
                      <th aria-sort={sortField === "applicationDate" ? (sortDirection === "asc" ? "ascending" : "descending") : "none"}>
                        <button type="button" className="volunteer-sort-button" onClick={() => handleSort("applicationDate")} title="Başvuru tarihine göre sırala">
                          Başvuru Tarihi {getSortIcon("applicationDate")}
                        </button>
                      </th>
                      <th>Eğitim Düzeyi</th>
                      <th>Başvuru Durumu</th>
                      <th>İşlemler</th>
                    </tr>
                  </thead>
                  <tbody>
                    {!loading && volunteerData.map((volunteer) => (
                      <tr key={volunteer.key}>
                        <td data-label="Adı Soyadı">
                          <div className="volunteer-name-cell">
                            <div className="volunteer-avatar">{getInitials(volunteer.fullName)}</div>
                            <span>{volunteer.fullName}</span>
                          </div>
                        </td>
                        <td data-label="Başvuru Tarihi">{formatDate(volunteer.applicationDate)}</td>
                        <td data-label="Eğitim Düzeyi">{volunteer.educationLevel || "—"}</td>
                        <td data-label="Başvuru Durumu">
                          <span className={getStatusClass(volunteer.status)}>
                            <span className="status-dot"></span>
                            {volunteer.status}
                          </span>
                        </td>
                        <td data-label="İşlemler">
                          <div style={{ position: "relative", display: "inline-block" }} onClick={(event) => event.stopPropagation()}>
                            <button
                              type="button"
                              className={`volunteer-action-trigger${activeMenuId === volunteer.key ? " is-active" : ""}`}
                              aria-label={`${volunteer.fullName} için işlemler`}
                              onClick={(event) => {
                                if (activeMenuId === volunteer.key) {
                                  setActiveMenuId(null);
                                  setMenuPosition(null);
                                  return;
                                }
                                const rect = event.currentTarget.getBoundingClientRect();
                                const menuHeight = 150;
                                const openUpward = window.innerHeight - rect.bottom < menuHeight + 12;
                                setMenuPosition({
                                  top: openUpward ? rect.top - menuHeight - 6 : rect.bottom + 6,
                                  left: Math.max(8, rect.right - 150),
                                });
                                setActiveMenuId(volunteer.key);
                              }}
                            >
                              ⋮
                            </button>
                            {activeMenuId === volunteer.key && (
                              <div
                                className="volunteer-action-menu"
                                style={{ top: menuPosition?.top ?? 0, left: menuPosition?.left ?? 0 }}
                              >
                                <button type="button" onClick={() => handleAction("Detayları Gör", volunteer)}>Detayları Gör</button>
                                {volunteer.id && canManage && (
                                  <button type="button" onClick={() => void openEditDialog(volunteer)}>Düzenle</button>
                                )}
                                {volunteer.id && isAdmin && (
                                  <button type="button" className="danger" onClick={() => handleDeleteVolunteer(volunteer)}>Sil</button>
                                )}
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {showEmptyState && (
                <div className="empty-state">
                  <div className="empty-state-icon">🔎</div>
                  <h3>Gönüllü bulunamadı</h3>
                  <p>Arama veya filtreleme şartlarını değiştirerek tekrar deneyebilirsiniz.</p>
                  <button type="button" onClick={clearFilters}>Filtreleri Temizle</button>
                </div>
              )}
            </div>

            {totalCount > PAGE_SIZE && (
              <div className="volunteer-pagination">
                <span>{Math.min((page - 1) * PAGE_SIZE + 1, totalCount)}–{Math.min(page * PAGE_SIZE, totalCount)} / {totalCount} kayıt</span>
                <div className="pagination-controls">
                  <button type="button" disabled={page === 1} onClick={() => setPage((current) => current - 1)}>‹ Önceki</button>
                  {getVisiblePages(page, totalPages).map((item, index) => item === "ellipsis"
                    ? <span className="pagination-ellipsis" key={`ellipsis-${index}`}>…</span>
                    : <button type="button" className={item === page ? "active" : ""} key={item} onClick={() => setPage(item)}>{item}</button>)}
                  <button type="button" disabled={page === totalPages} onClick={() => setPage((current) => current + 1)}>Sonraki ›</button>
                </div>
              </div>
            )}
          </section>
        </main>
      </div>

      {createOpen && (
        <CreateVolunteerDialog
          provinceName={sessionUser?.provinceName || scopeName || ""}
          isProvinceManager={isProvinceManager}
          onClose={() => setCreateOpen(false)}
          onCreated={() => {
            setCreateOpen(false);
            setPage(1);
            setRefreshKey((key) => key + 1);
          }}
        />
      )}

      {editVolunteer && (
        <EditVolunteerDialog
          volunteer={editVolunteer}
          provinceName={sessionUser?.provinceName || scopeName || ""}
          isProvinceManager={isProvinceManager}
          onClose={() => setEditVolunteer(null)}
          onSaved={() => {
            setEditVolunteer(null);
            setRefreshKey((key) => key + 1);
          }}
        />
      )}
    </div>
  );
}

function getVisiblePages(currentPage, totalPages) {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, index) => index + 1);
  const pages = [1];
  if (currentPage > 4) pages.push("ellipsis");
  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);
  for (let pageNumber = start; pageNumber <= end; pageNumber += 1) pages.push(pageNumber);
  if (currentPage < totalPages - 3) pages.push("ellipsis");
  pages.push(totalPages);
  return pages;
}
