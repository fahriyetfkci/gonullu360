import React, { useEffect, useState } from 'react';
import Sidebar from '../components/Sidebar';
import Navbar from '../components/Navbar';
import { getApplication, getStoredUser, updateApplicationStatus } from '../services/api';

export default function ApplicationDetailPage() {
  const normalizedRole = String(getStoredUser()?.role || '').trim().toUpperCase();
  const canReview = normalizedRole === 'ADMIN' || normalizedRole === 'YÖNETİCİ';
  const id = window.location.hash.match(/^#application\/(\d+)$/)?.[1];
  const [application, setApplication] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!id) return setError('Başvuru numarası bulunamadı.');
    getApplication(id).then(setApplication).catch(() => setError('Başvuru bilgileri yüklenemedi.'));
  }, [id]);

  const changeStatus = async (status) => {
    if (!canReview) return;
    setSaving(true);
    setError('');
    try {
      const updated = await updateApplicationStatus(id, status);
      if (updated.volunteerId) {
        localStorage.setItem('selectedVolunteerId', String(updated.volunteerId));
        window.location.hash = `#profile/${updated.volunteerId}`;
        return;
      }
      setApplication(current => ({ ...current, status: updated.status }));
    } catch (requestError) {
      setError(requestError.response?.status === 401
        ? 'Bu işlem için yönetici oturumunun açılması gerekiyor.'
        : 'Başvuru durumu güncellenemedi.');
    } finally {
      setSaving(false);
    }
  };

  return <div style={styles.page}>
    <Sidebar />
    <div style={styles.content}>
      <Navbar />
      <main style={styles.main}>
        <div style={styles.toolbar}>
          <div>
            <h1 style={styles.title}>Başvuru Detayı</h1>
            <p style={styles.subtitle}>
              {canReview
                ? 'Başvuru bilgilerini ve mevcut durumunu inceleyebilirsiniz.'
                : 'Başvuru bilgilerini salt okunur olarak inceleyebilirsiniz.'}
            </p>
          </div>
          <button type="button" style={styles.back} onClick={() => { window.location.hash = '#applications'; }}>← Başvurulara Dön</button>
        </div>
        {error && <div style={styles.error} role="alert">{error}</div>}
        {!application && !error && <div style={styles.card}>Başvuru yükleniyor...</div>}
        {application && <div style={styles.card}>
          <div style={styles.header}>
            <div style={styles.avatar}>{initials(application.name)}</div>
            <div><h2 style={{ margin: '0 0 8px' }}>{application.name}</h2><StatusBadge status={application.status} /></div>
            <strong style={styles.code}>#{String(application.id).padStart(5, '0')}</strong>
          </div>
          <div style={styles.grid}>
            <Info label="Başvuru Tarihi" value={formatDate(application.applicationDate || application.created_at)} />
            <Info label="Eğitim Düzeyi" value={application.education} />
            <Info label="Şehir" value={application.city || application.provinceName} />
            <Info label="Cinsiyet" value={application.gender} />
            <Info label="Yaş" value={`${application.age} yaşında`} />
            <Info label="Başvuru Durumu" value={application.status} />
            <Info label="Telefon" value={application.phone} />
            <Info label="E-posta" value={application.email} />
            <Info label="Adres" value={application.address} />
          </div>
          <section style={styles.section}>
            <h3>İlgi Alanları</h3>
            <div style={styles.tags}>
              {application.interests?.length
                ? application.interests.map(item => <span key={item} style={styles.tag}>{item}</span>)
                : <span style={styles.emptyText}>İlgi alanı eklenmemiş.</span>}
            </div>
          </section>
          <section style={styles.section}>
            <h3>Ön Yazı</h3>
            <p style={styles.paragraph}>{application.coverLetter || 'Ön yazı eklenmemiş.'}</p>
          </section>
          {application.evaluationNote && <section style={styles.section}>
            <h3>Değerlendirme Notu</h3>
            <p style={styles.paragraph}>{application.evaluationNote}</p>
          </section>}
          {canReview && application.status === 'İşlem Bekliyor' && <div style={styles.actions}>
            <button disabled={saving} style={styles.rejectButton} onClick={() => changeStatus('Reddedildi')}>Reddet</button>
            <button disabled={saving} style={styles.acceptButton} onClick={() => changeStatus('Aktif Gönüllü')}>Kabul Et</button>
          </div>}
          {canReview && application.status === 'Reddedildi' && <div style={styles.actions}>
            <span style={{ ...styles.notice, margin: 0, flex: 1 }}>Bu başvuru reddedilmiş.</span>
            <button disabled={saving} style={styles.reviewButton} onClick={() => changeStatus('İşlem Bekliyor')}>Yeniden Değerlendir</button>
          </div>}
        </div>}
      </main>
    </div>
  </div>;
}

function Info({ label, value }) {
  return <div style={{ ...styles.info, minWidth: 0 }}>
    <small style={styles.label}>{label}</small>
    <strong style={{ maxWidth: '100%', overflowWrap: 'anywhere', wordBreak: 'break-word', lineHeight: 1.35 }}>{value || 'Eklenmemiş'}</strong>
  </div>;
}

function StatusBadge({ status }) {
  const rejected = status === 'Reddedildi';
  const active = status === 'Aktif Gönüllü';
  const background = rejected ? 'var(--g360-danger-soft-4)' : active ? 'var(--g360-success-soft)' : 'var(--g360-warning-soft)';
  const color = rejected ? 'var(--g360-danger-strong)' : active ? 'var(--g360-success-text-5)' : 'var(--g360-warning-text)';
  return <span style={{ ...styles.badge, background, color }}>{status}</span>;
}

function initials(name) {
  return String(name || '').split(' ').filter(Boolean).map(item => item[0]).slice(0, 2).join('').toLocaleUpperCase('tr-TR');
}

function formatDate(value) {
  if (!value) return '—';
  const [year, month, day] = String(value).slice(0, 10).split('-');
  if (!year || !month || !day) return String(value);
  return `${day}.${month}.${year}`;
}

const styles = {
  page: { display: 'flex', minHeight: '100vh', background: 'var(--g360-bg-page)', color: 'var(--g360-text)' },
  content: { flex: 1, minWidth: 0 },
  main: { padding: 'clamp(18px, 3vw, 34px) clamp(14px, 3vw, 38px)' },
  toolbar: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '14px 20px', marginBottom: 'clamp(16px, 2.5vw, 24px)', flexWrap: 'wrap' },
  title: { margin: 0, color: 'var(--g360-text)' },
  subtitle: { margin: '7px 0 0', color: 'var(--g360-text-soft)' },
  back: { padding: '9px 14px', border: '1px solid var(--g360-border-input)', borderRadius: 8, background: 'var(--g360-surface)', color: 'var(--g360-text-menu)', cursor: 'pointer', font: 'inherit' },
  card: { padding: 'clamp(16px, 3vw, 28px)', border: '1px solid var(--g360-border)', borderRadius: 16, background: 'var(--g360-surface)', boxShadow: 'var(--g360-card-shadow)' },
  header: { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 'clamp(12px, 2vw, 16px)', paddingBottom: 'clamp(16px, 2.5vw, 24px)', borderBottom: '1px solid var(--g360-nav-border)' },
  avatar: { width: 64, height: 64, flexShrink: 0, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--g360-success-soft-6)', color: 'var(--g360-success-text-6)', fontWeight: 700, fontSize: 20 },
  code: { marginLeft: 'auto', fontSize: 'clamp(18px, 2.5vw, 22px)', color: 'var(--g360-icon-muted)' },
  badge: { display: 'inline-block', padding: '6px 11px', borderRadius: 18, fontSize: 12, fontWeight: 600 },
  grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,150px),1fr))', gap: 16, marginTop: 24 },
  info: { padding: 'clamp(13px, 2vw, 17px)', border: '1px solid var(--g360-border-row)', borderRadius: 10, display: 'flex', flexDirection: 'column', gap: 7 },
  label: { color: 'var(--g360-text-note-meta)' },
  notice: { marginTop: 24, padding: 15, borderRadius: 10, background: 'var(--g360-warning-soft)', color: 'var(--g360-warning-text)' },
  error: { padding: 20, borderRadius: 10, background: 'var(--g360-danger-soft)', color: 'var(--g360-danger-text)' },
  actions: { display: 'flex', justifyContent: 'flex-end', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginTop: 24 },
  rejectButton: { padding: '11px 22px', border: '1px solid var(--g360-danger-border)', borderRadius: 8, background: 'var(--g360-surface)', color: 'var(--g360-danger-strong)', cursor: 'pointer', font: 'inherit', fontWeight: 600 },
  acceptButton: { padding: '11px 22px', border: 0, borderRadius: 8, background: 'var(--g360-accent)', color: 'var(--g360-on-brand)', cursor: 'pointer', font: 'inherit', fontWeight: 600 },
  reviewButton: { padding: '11px 18px', border: '1px solid var(--g360-warning-text)', borderRadius: 8, background: 'var(--g360-surface)', color: 'var(--g360-warning-text)', cursor: 'pointer', font: 'inherit', fontWeight: 600 },
  section: { marginTop: 24, paddingTop: 8 },
  tags: { display: 'flex', flexWrap: 'wrap', gap: 8 },
  tag: { padding: '7px 11px', borderRadius: 16, background: 'var(--g360-chip-bg)', color: 'var(--g360-chip-text)', fontSize: 12 },
  emptyText: { color: 'var(--g360-text-soft)', fontSize: 13 },
  paragraph: { padding: 'clamp(12px, 2vw, 16px)', border: '1px solid var(--g360-border-row)', borderRadius: 10, color: 'var(--g360-text-menu)', lineHeight: 1.6, margin: 0, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' },
};
