import React, { useRef, useState } from "react";
import * as XLSX from "xlsx";
import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";
import { importVolunteers, undoVolunteerImport } from "../services/api";
import "./DataEntryPage.css";
import "./DataEntryExtras.css";
import { addDataUpload, errorMessage } from "../services/localStore";

const importStorageKey = "lastVolunteerImport";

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

export default function DataEntryPage() {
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
          <h1>Veri Girişi</h1>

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
        </main>
      </div>
    </div>
  );
}
