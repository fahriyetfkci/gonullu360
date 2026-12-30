import React, { useRef, useState } from "react";
import * as XLSX from "xlsx";
import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";
import { createApplication, getStoredUser, importVolunteers, undoVolunteerImport } from "../services/api";
import "./DataEntryPage.css";
import "./DataEntryExtras.css";
import { addDataUpload, errorMessage } from "../services/localStore";

const importStorageKey = "lastVolunteerImport";
const APPLICATION_EDUCATIONS = ["Lise", "Ön Lisans", "Lisans", "Yüksek Lisans"];

const normalizeHeader = (value) =>
  String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/ı/g, "i")
    .replace(/ş/g, "s")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ");

const headerAliases = {
  isim: "name",
  ad: "name",
  "ad soyad": "name",
  name: "name",
  sehir: "city",
  il: "city",
  city: "city",
  cinsiyet: "gender",
  gender: "gender",
  yas: "age",
  age: "age",
  egitim: "education",
  "egitim duzeyi": "education",
  "egitim durumu": "education",
  education: "education",
};

const validateRow = (row) => {
  const errors = [];
  if (!String(row.name ?? "").trim()) errors.push("İsim zorunlu");
  if (!String(row.city ?? "").trim()) errors.push("Şehir zorunlu");
  if (!String(row.gender ?? "").trim()) errors.push("Cinsiyet zorunlu");
  const age = Number(row.age);
  if (!Number.isInteger(age) || age < 1 || age > 120) errors.push("Yaş geçersiz");
  return errors;
};

const mapSpreadsheetRow = (raw) => {
  const mapped = {};
  Object.entries(raw).forEach(([key, value]) => {
    const field = headerAliases[normalizeHeader(key)];
    if (field && mapped[field] === undefined) mapped[field] = value;
  });
  return {
    name: String(mapped.name ?? "").trim(),
    city: String(mapped.city ?? "").trim(),
    gender: String(mapped.gender ?? "").trim(),
    age: Number(mapped.age),
    education: String(mapped.education ?? "").trim(),
  };
};

const readStoredImport = () => {
  try {
    const stored = localStorage.getItem(importStorageKey);
    return stored ? JSON.parse(stored) : null;
  } catch {
    return null;
  }
};

function ApplicationEntryForm({ isProvinceManager, provinceName }) {
  const emptyForm = { name: "", gender: "", age: "", education: "", phone: "", email: "", address: "", coverLetter: "" };
  const [form, setForm] = useState(emptyForm);
  const [city, setCity] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [saving, setSaving] = useState(false);

  const change = (field) => (event) => {
    setForm((current) => ({ ...current, [field]: event.target.value }));
    setError("");
    setSuccess("");
  };

  const clearForm = () => {
    setForm(emptyForm);
    if (!isProvinceManager) setCity("");
    setError("");
    setSuccess("");
  };

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setSuccess("");

    const name = form.name.trim();
    if (!name) return setError("Ad soyad zorunludur.");
    if (!isProvinceManager && !city.trim()) return setError("Şehir zorunludur.");
    if (!form.gender) return setError("Cinsiyet zorunludur.");
    const age = Number(form.age);
    if (!Number.isInteger(age) || age < 1 || age > 120) return setError("Geçerli bir yaş girin.");
    if (!form.education) return setError("Eğitim düzeyi zorunludur.");

    const payload = {
      name,
      gender: form.gender,
      age,
      education: form.education,
      phone: form.phone.trim(),
      email: form.email.trim(),
      address: form.address.trim(),
      coverLetter: form.coverLetter.trim(),
      ...(isProvinceManager ? {} : { city: city.trim() }),
    };

    setSaving(true);
    try {
      const created = await createApplication(payload);
      clearForm();
      setSuccess(created?.id
        ? `${name} başvurusu kaydedildi. Başvuru numarası: #${String(created.id).padStart(5, "0")}`
        : `${name} başvurusu kaydedildi.`);
      if (created?.id) {
        window.location.hash = `application/${created.id}`;
      }
    } catch (requestError) {
      const serverError = requestError?.response?.data?.error;
      setError(typeof serverError === "string"
        ? serverError
        : serverError?.message || "Başvuru kaydedilemedi. Alanları kontrol edip tekrar deneyin.");
    } finally {
      setSaving(false);
    }
  };

  const missingRequired = [
    !form.name.trim() && "Ad soyad",
    !isProvinceManager && !city.trim() && "Şehir",
    !form.gender && "Cinsiyet",
    (!Number.isInteger(Number(form.age)) || Number(form.age) < 1 || Number(form.age) > 120) && "Yaş",
    !form.education && "Eğitim düzeyi",
  ].filter(Boolean);
  const requiredCount = isProvinceManager ? 4 : 5;
  const completedCount = requiredCount - missingRequired.length;

  return (
    <div className="data-entry-cols">
      <form className="data-entry-panel data-entry-application-form" onSubmit={submit} noValidate>
        <div className="data-entry-formrow">
          <div className="data-entry-formrow-head">
            <h2>Kişi</h2>
            <p>Bu bölümdeki tüm alanlar zorunludur.</p>
          </div>
          <div className="data-entry-form-grid">
            <label className="data-entry-field">
              Ad Soyad
              <input className="data-entry-input" name="name" value={form.name} onChange={change("name")} maxLength={200} autoComplete="off" required />
            </label>
            <fieldset className="data-entry-choice-field data-entry-col-8">
              <legend className="data-entry-legend">Cinsiyet</legend>
              <div className="data-entry-choice" role="radiogroup" aria-label="Cinsiyet">
                {["Kadın", "Erkek"].map((value) => (
                  <label key={value}>
                    <input type="radio" name="gender" value={value} required checked={form.gender === value} onChange={change("gender")} />
                    {value}
                  </label>
                ))}
              </div>
            </fieldset>
            <label className="data-entry-field data-entry-col-4">
              Yaş
              <input className="data-entry-input" name="age" type="number" min={1} max={120} value={form.age} onChange={change("age")} required />
            </label>
            {isProvinceManager ? (
              <label className="data-entry-field data-entry-col-6">
                İl
                <input className="data-entry-input" value={provinceName || "Oturum iliniz"} readOnly disabled aria-label="İl" />
                <small>İl bilgisi oturumunuzdan otomatik atanır.</small>
              </label>
            ) : (
              <label className="data-entry-field data-entry-col-6">
                Şehir
                <input
                  className="data-entry-input"
                  name="city"
                  value={city}
                  onChange={(event) => {
                    setCity(event.target.value);
                    setError("");
                  }}
                  maxLength={200}
                  autoComplete="off"
                  placeholder="Yazmaya başlayın"
                  required
                />
              </label>
            )}
            <label className="data-entry-field data-entry-col-6">
              Eğitim Düzeyi
              <select className="data-entry-input" name="education" value={form.education} onChange={change("education")} required>
                <option value="">Seçin</option>
                {APPLICATION_EDUCATIONS.map((level) => <option key={level} value={level}>{level}</option>)}
              </select>
            </label>
          </div>
        </div>

        <div className="data-entry-formrow">
          <div className="data-entry-formrow-head">
            <h2>İletişim</h2>
            <p>E-posta girilirse toplu gönderimlere de eklenebilir.</p>
          </div>
          <div className="data-entry-form-grid">
            <label className="data-entry-field data-entry-col-6">
              Telefon
              <input className="data-entry-input" name="phone" type="tel" value={form.phone} onChange={change("phone")} maxLength={40} placeholder="05XX XXX XX XX" />
            </label>
            <label className="data-entry-field data-entry-col-6">
              E-posta
              <input className="data-entry-input" name="email" type="email" value={form.email} onChange={change("email")} maxLength={200} placeholder="ad@ornek.com" />
            </label>
            <label className="data-entry-field">
              Adres
              <input className="data-entry-input" name="address" value={form.address} onChange={change("address")} maxLength={4000} />
            </label>
          </div>
        </div>

        <div className="data-entry-formrow">
          <div className="data-entry-formrow-head">
            <h2>Ön yazı</h2>
            <p>Neden gönüllü olmak istiyor, ne yapabilir?</p>
          </div>
          <div className="data-entry-form-grid">
            <label className="data-entry-field">
              Ön Yazı
              <textarea className="data-entry-input data-entry-textarea" name="coverLetter" aria-label="Ön Yazı" value={form.coverLetter} onChange={change("coverLetter")} maxLength={4000} rows={5} />
              <small>İsteğe bağlı</small>
            </label>
          </div>
        </div>

        {error && <p className="data-entry-notice data-entry-notice--error" role="alert">{error}</p>}
        {success && <p className="data-entry-notice data-entry-notice--success" role="status">{success}</p>}

        <div className="data-entry-formfoot">
          <div className="data-entry-formfoot-info">
            {isProvinceManager ? (
              <p className="data-entry-form-note"><a href="#data-entry/records">Rapor girişlerini görüntüle →</a></p>
            ) : (
              <span className="data-entry-form-hint">Kayıttan sonra başvuru inceleme sayfası açılır.</span>
            )}
          </div>
          <div className="data-entry-form-actions">
            <button type="button" className="data-entry-secondary-button" onClick={clearForm} disabled={saving}>Temizle</button>
            <button type="submit" className="data-entry-save-button" disabled={saving}>{saving ? "Kaydediliyor…" : "Başvuruyu Kaydet"}</button>
          </div>
        </div>
      </form>

      <aside className="data-entry-side" aria-label="Başvuru özeti">
        <section className="data-entry-summary">
          <div className="data-entry-summary-top">
            <span className="data-entry-summary-avatar" aria-hidden="true">
              {form.name.trim()
                ? form.name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("").toLocaleUpperCase("tr-TR")
                : (
                  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
                    <circle cx="12" cy="8" r="3.5" />
                    <path d="M5 20c1.4-3.6 4-5.4 7-5.4s5.6 1.8 7 5.4" />
                  </svg>
                )}
            </span>
            <div>
              <h2>{form.name.trim() || "Yeni başvuru"}</h2>
              <p>{[isProvinceManager ? provinceName : city.trim(), form.age && `${form.age} yaşında`].filter(Boolean).join(", ") || "Bilgiler girildikçe dolar"}</p>
            </div>
          </div>
          <div className="data-entry-summary-progress">
            <p><span>Zorunlu bilgiler</span><b>{completedCount} / {requiredCount}</b></p>
            <div className={`data-entry-meter${completedCount === requiredCount ? " is-full" : ""}`} aria-hidden="true"><i style={{ width: `${requiredCount ? (completedCount / requiredCount) * 100 : 0}%` }} /></div>
            <small>{missingRequired.length ? `Eksik: ${missingRequired.join(", ").toLocaleLowerCase("tr-TR")}` : "Kaydetmeye hazır"}</small>
          </div>
        </section>
      </aside>
    </div>
  );
}

export default function DataEntryPage() {
  const storedUser = typeof getStoredUser === "function" ? getStoredUser() : null;
  const normalizedRole = String(storedUser?.role || "").trim().toUpperCase();
  const isProvinceManager = normalizedRole === "IL_SORUMLUSU" || normalizedRole === "İL SORUMLUSU";
  const provinceName = storedUser?.provinceName || "";
  const [mode, setMode] = useState(isProvinceManager ? "single" : "import");
  const showBulk = !isProvinceManager && mode === "import";
  const showSingleForm = isProvinceManager || mode === "single";
  const fileInputRef = useRef(null);

  const [selectedFile, setSelectedFile] = useState(null);
  const [previewRows, setPreviewRows] = useState([]);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(() => {
    const stored = readStoredImport();
    return stored?.count
      ? `${stored.count} gönüllü içe aktarıldı. Geri alabilirsiniz.`
      : "";
  });
  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isUndoing, setIsUndoing] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [sendResult, setSendResult] = useState(null);
  const [lastImport, setLastImport] = useState(readStoredImport);

  const allowedExtensions = ["csv", "xlsx", "xls"];

  const storeLastImport = (value) => {
    setLastImport(value);
    try {
      if (value) localStorage.setItem(importStorageKey, JSON.stringify(value));
      else localStorage.removeItem(importStorageKey);
    } catch {
      // Depolama kullanılamıyorsa oturum içi durum yeterlidir.
    }
  };

  const processFile = async (file) => {
    setSelectedFile(file);
    setPreviewRows([]);
    setError("");
    setSuccess("");
    setSendResult(null);
    setIsParsing(true);

    try {
      const buffer = await file.arrayBuffer();
      const extension = file.name.split(".").pop()?.toLowerCase();
      let workbook;

      if (extension === "csv") {
        const text = new TextDecoder("utf-8").decode(buffer);
        const firstLine = text.split(/\r?\n/, 1)[0] || "";
        const delimiter = firstLine.includes(";") && !firstLine.includes(",") ? ";" : ",";
        workbook = XLSX.read(text, { type: "string", FS: delimiter });
      } else {
        workbook = XLSX.read(buffer, { type: "array" });
      }

      const sheetName = workbook.SheetNames[0];
      const sheet = sheetName ? workbook.Sheets[sheetName] : null;
      const rawRows = sheet ? XLSX.utils.sheet_to_json(sheet, { defval: "" }) : [];

      if (!rawRows.length) {
        setError("Dosyada ön izlenecek satır bulunamadı.");
        return;
      }

      const rows = rawRows.map((raw, index) => {
        const row = mapSpreadsheetRow(raw);
        return {
          ...row,
          key: `${Date.now()}-${index}-${Math.random().toString(16).slice(2)}`,
          rowNumber: index + 2,
          errors: validateRow(row),
        };
      });

      setPreviewRows(rows);
    } catch {
      setError("Dosya okunamadı. Lütfen geçerli bir CSV veya Excel dosyası seçiniz.");
    } finally {
      setIsParsing(false);
    }
  };

  const checkFile = (file) => {
    if (!file || isSaving || isSending) {
      return;
    }

    const extension = file.name.split(".").pop()?.toLowerCase();

    if (!allowedExtensions.includes(extension)) {
      setSelectedFile(null);
      setPreviewRows([]);
      setError("Lütfen CSV veya Excel dosyası seçiniz.");

      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }

      return;
    }

    processFile(file);
  };

  const handleFileSelect = (event) => {
    const file = event.target.files?.[0];
    checkFile(file);
  };

  const handleUploadAreaClick = () => {
    fileInputRef.current?.click();
  };

  const handleUploadAreaKeyDown = (event) => {
    // İçerideki "×" butonunda Enter'a basılınca dosya penceresi açılmasın.
    if (event.target !== event.currentTarget) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      fileInputRef.current?.click();
    }
  };

  const handleDragEnter = (event) => {
    event.preventDefault();
    setIsDragging(true);
  };

  const handleDragOver = (event) => {
    event.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (event) => {
    event.preventDefault();
    // Alanın içindeki yazı/simge üzerinden geçerken vurgulama titremesin.
    if (event.currentTarget.contains(event.relatedTarget)) return;
    setIsDragging(false);
  };

  const handleDrop = (event) => {
    event.preventDefault();
    setIsDragging(false);

    const file = event.dataTransfer.files?.[0];
    checkFile(file);
  };

  const handleRemoveFile = (event) => {
    event?.stopPropagation();
    if (isSaving || isSending) return;

    setSelectedFile(null);
    setPreviewRows([]);
    setError("");
    setSuccess("");
    setSendResult(null);

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleRemoveRow = (key) => {
    if (isSaving || isSending) return;

    setPreviewRows((rows) => rows.filter((row) => row.key !== key));
    setError("");
  };

  const handleSave = async () => {
    if (isSaving || isSending) return;

    setError("");
    setSuccess("");

    if (!previewRows.length) {
      setError("Kaydedilecek satır bulunmuyor.");
      return;
    }

    if (previewRows.some((row) => row.errors.length)) {
      setError("Geçersiz satırlar var. Kaydetmeden önce bu satırları silin.");
      return;
    }

    setIsSaving(true);
    try {
      const result = await importVolunteers(
        previewRows.map(({ name, city, gender, age, education }) => ({
          name,
          city,
          gender,
          age,
          education,
        }))
      );

      const imported = {
        ids: result.volunteerIds || [],
        count: result.imported ?? previewRows.length,
        at: new Date().toISOString(),
      };

      storeLastImport(imported);
      setSuccess(`${imported.count} gönüllü başarıyla kaydedildi.`);
      setPreviewRows([]);
      setSelectedFile(null);

      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    } catch (requestError) {
      setError(
        requestError.response?.data?.error ||
          "İçe aktarma sırasında bir hata oluştu."
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleUndo = async () => {
    if (!lastImport?.ids?.length) return;

    setError("");
    setSuccess("");
    setIsUndoing(true);
    try {
      const result = await undoVolunteerImport(lastImport.ids);
      storeLastImport(null);
      setSuccess(
        result.deleted
          ? `Son içe aktarma geri alındı (${result.deleted} kayıt silindi).`
          : "Geri alınacak kayıt bulunamadı."
      );
    } catch (requestError) {
      setError(
        requestError.response?.data?.error ||
          "İçe aktarma geri alınamadı."
      );
    } finally {
      setIsUndoing(false);
    }
  };

  const hasInvalidRows = previewRows.some((row) => row.errors.length);

  // Seçilen dosya gönderildiğinde içeriği okunur ve onaya gönderilir.
  // Bu, doğrudan Kaydet akışına alternatif olarak onay kuyruğunu kullanır.
  const handleSend = async () => {
    if (!selectedFile || isSaving || isSending) return;

    setIsSending(true);
    setError("");
    setSuccess("");
    setSendResult(null);
    try {
      // Dosya sunucuya gönderilir; içerik sunucuda okunup onaya alınır.
      const upload = await addDataUpload(selectedFile);
      setSendResult({ fileName: upload.fileName, rowCount: upload.rowCount, note: upload.note });
      setSelectedFile(null);
      setPreviewRows([]);
      if (fileInputRef.current) fileInputRef.current.value = "";
    } catch (sendError) {
      setError(errorMessage(sendError, "Dosya gönderilemedi."));
    } finally {
      setIsSending(false);
    }
  };
  return (
    <div className="data-entry-page">
      <Sidebar />

      <div className="data-entry-main">
        <Navbar />

        <main className="data-entry-content">
          <header className="data-entry-header">
            <div className="data-entry-heading">
              <h1>Veri Girişi</h1>
              <p className="data-entry-subtitle">
                {isProvinceManager
                  ? "Tek bir başvuru kaydedin; il bilgisi oturumunuzdan otomatik atanır."
                  : "Tek bir başvuru kaydedin ya da hazır listenizi toplu yükleyin."}
              </p>
            </div>
            {!isProvinceManager && (
              <div className="data-entry-mode-switch" role="group" aria-label="Giriş türü">
                <button type="button" className={mode === "single" ? "is-active" : ""} aria-pressed={mode === "single"} onClick={() => setMode("single")}>Tek başvuru</button>
                <button type="button" className={mode === "import" ? "is-active" : ""} aria-pressed={mode === "import"} onClick={() => setMode("import")}>Toplu yükleme</button>
              </div>
            )}
          </header>

          {showSingleForm && (
            <ApplicationEntryForm isProvinceManager={isProvinceManager} provinceName={provinceName} />
          )}

          {showBulk && <>
          <section className="data-entry-panel data-entry-import-panel">
          <div className="data-entry-formrow-head">
            <h2>Toplu yükleme</h2>
            <p>Gönüllü listenizi CSV, XLSX veya XLS formatında yükleyin.</p>
          </div>
          <p className="data-entry-description">
            Bu alana gönüllü listenizi
            <br />
            (CSV, XLSX veya XLS formatında) yükleyebilirsiniz.
          </p>

          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.xlsx,.xls"
            onChange={handleFileSelect}
            className="data-entry-file-input"
          />

          <div
            className={`data-entry-upload-area ${
              isDragging ? "data-entry-upload-area-dragging" : ""
            }`}
            onClick={handleUploadAreaClick}
            onKeyDown={handleUploadAreaKeyDown}
            onDragEnter={handleDragEnter}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            role="button"
            tabIndex={0}
            aria-label="Gönüllü listesini yükle"
          >
            <div className="data-entry-upload-icon">
              <span>↑</span>
            </div>

            {selectedFile ? (
              <div className="data-entry-selected-file">
                <span className="data-entry-file-name">
                  {selectedFile.name}
                </span>

                <button
                  type="button"
                  className="data-entry-remove-file"
                  onClick={handleRemoveFile}
                  aria-label="Seçilen dosyayı kaldır"
                  title="Dosyayı kaldır"
                >
                  ×
                </button>
              </div>
            ) : (
              <span className="data-entry-upload-text">
                Sürükle Bırak
              </span>
            )}
          </div>

          <div className="data-entry-feedback">
            {isParsing && <p className="data-entry-info">Dosya okunuyor...</p>}
            {error && <p className="data-entry-error">{error}</p>}
            {success && (
              <p className="data-entry-success" role="status">
                {success}
              </p>
            )}
            {lastImport?.ids?.length ? (
              <button
                type="button"
                className="data-entry-undo-button"
                onClick={handleUndo}
                disabled={isUndoing}
              >
                {isUndoing ? "Geri alınıyor..." : "Son içe aktarmayı geri al"}
              </button>
            ) : null}
          </div>

          {previewRows.length ? (
            <section className="data-entry-preview">
              <div className="data-entry-preview-header">
                <h2>Ön İzleme</h2>
                <span>{previewRows.length} satır</span>
              </div>

              <div className="data-entry-table-wrapper">
                <table className="data-entry-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>İsim</th>
                      <th>Şehir</th>
                      <th>Cinsiyet</th>
                      <th>Yaş</th>
                      <th>Eğitim</th>
                      <th>Durum</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {previewRows.map((row) => (
                      <tr
                        key={row.key}
                        className={row.errors.length ? "data-entry-row-invalid" : ""}
                      >
                        <td>{row.rowNumber}</td>
                        <td>{row.name || "—"}</td>
                        <td>{row.city || "—"}</td>
                        <td>{row.gender || "—"}</td>
                        <td>{Number.isFinite(row.age) ? row.age : "—"}</td>
                        <td>{row.education || "—"}</td>
                        <td>
                          {row.errors.length ? (
                            <span className="data-entry-row-error">
                              {row.errors.join(", ")}
                            </span>
                          ) : (
                            <span className="data-entry-row-ok">Hazır</span>
                          )}
                        </td>
                        <td>
                          <button
                            type="button"
                            className="data-entry-row-remove"
                            onClick={() => handleRemoveRow(row.key)}
                            aria-label={`${row.rowNumber}. satırı sil`}
                          >
                            Sil
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {hasInvalidRows && (
                <p className="data-entry-error">
                  Geçersiz satırları silmeden kayıt yapılamaz.
                </p>
              )}

              <div className="data-entry-preview-actions">
                <button
                  type="button"
                  className="data-entry-save-button"
                  onClick={handleSave}
                  disabled={isSaving || isSending || hasInvalidRows}
                >
                  {isSaving ? "Kaydediliyor..." : "Kaydet"}
                </button>
                <button
                  type="button"
                  className="data-entry-secondary-button"
                  onClick={handleRemoveFile}
                  disabled={isSaving || isSending}
                >
                  Vazgeç
                </button>
              </div>
            </section>
          ) : null}

          {selectedFile && (
            <button
              type="button"
              className="data-entry-send-button"
              onClick={handleSend}
              disabled={isSending || isSaving}
            >
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 3 10 14" /><path d="m21 3-7 18-4-7-7-4 18-7Z" /></svg>
              {isSending ? "Gönderiliyor…" : "Onaya Gönder"}
            </button>
          )}

          {sendResult && (
            <div className="data-entry-send-result" role="status">
              <strong>{sendResult.fileName}</strong> onaya gönderildi
              {sendResult.rowCount ? ` (${sendResult.rowCount} kayıt)` : ""}.
              {sendResult.note && <small>{sendResult.note}</small>}
              <a href="#data-entry/records">Verileri görüntüle →</a>
            </div>
          )}

          <a
            className="data-entry-example-button"
            href={`${import.meta.env.BASE_URL}ornek-gonullu-formu.xlsx`}
            download="ornek-gonullu-formu.xlsx"
          >
            Örnek Excel Formu
          </a>
          </section>
          </>}
        </main>
      </div>
    </div>
  );
}
