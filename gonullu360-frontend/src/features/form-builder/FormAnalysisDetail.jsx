import { useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { getForms, getFormSubmissions } from "../../services/api";

const COLORS = ["#08b485", "#5f65e8", "#2b8de9", "#f39a18", "#ef4770", "#8a5cf5", "#31b6c8"];
const WEEKDAYS = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];
const axisTick = { fill: "#8995a5", fontSize: 11 };

const METRICS = {
  forms: { title: "Form Analizi", description: "Formların durumu, soru sayıları ve yanıt alma oranları" },
  responses: { title: "Yanıt Analizi", description: "Formlara gelen yanıtlar ve soru bazında cevap dağılımları" },
  last30: { title: "Son 30 Gün Analizi", description: "Son 30 gündeki günlük yanıt hareketi" },
};

const fieldsOf = (form) => (form?.schema?.sections || []).flatMap((section) => section.fields || []);
const submittedAt = (submission) => new Date(submission.submittedAt || submission.createdAt);

async function fetchSubmissions(formId, maxPages = 3) {
  const all = [];
  for (let page = 1; page <= maxPages; page += 1) {
    const result = await getFormSubmissions(formId, page, 100);
    all.push(...(result?.submissions || []));
    if (!result?.pagination || page >= result.pagination.totalPages) break;
  }
  return all;
}

function Card({ title, subtitle, wide, children }) {
  return (
    <article className={`form-analysis-card ${wide ? "form-analysis-card--full" : ""}`}>
      <div className="form-analysis-card__heading"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div></div>
      {children}
    </article>
  );
}

const Empty = ({ children }) => <div className="form-analysis-empty">{children}</div>;

export default function FormAnalysisDetail({ metric, analytics, onClose }) {
  const [forms, setForms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([getForms("published"), getForms("draft")])
      .then(([published, drafts]) => {
        if (!active) return;
        const map = new Map();
        [...(published?.forms || []), ...(drafts?.forms || [])].forEach((form) => map.set(form.id, form));
        setForms([...map.values()]);
      })
      .catch(() => active && setError("Form listesi yüklenemedi."))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, []);

  const info = METRICS[metric];

  return (
    <section className="form-analysis-detail" aria-label={info.title}>
      <header className="form-analysis-detail__header">
        <div><h2>{info.title}</h2><p>{info.description}</p></div>
        <button className="form-tools-back" type="button" onClick={onClose}>× Detayı kapat</button>
      </header>
      {loading && <div className="forms-management-empty">Detaylı analiz hazırlanıyor...</div>}
      {error && <p className="forms-management-error" role="alert">{error}</p>}
      {!loading && !error && metric === "forms" && <FormsMetric forms={forms} analytics={analytics} />}
      {!loading && !error && metric === "responses" && <ResponsesMetric forms={forms} analytics={analytics} />}
      {!loading && !error && metric === "last30" && <Last30Metric forms={forms} />}
    </section>
  );
}

/* ---------------- Toplam Form ---------------- */
function FormsMetric({ forms, analytics }) {
  const statusData = [
    { label: "Yayında", count: analytics?.summary?.publishedForms ?? forms.filter((form) => form.status === "published").length },
    { label: "Taslak", count: analytics?.summary?.draftForms ?? forms.filter((form) => form.status !== "published").length },
  ].filter((item) => item.count > 0);

  const questionData = forms
    .map((form) => ({ title: form.title, questions: fieldsOf(form).length, responses: form.submissionCount ?? 0 }))
    .sort((a, b) => b.questions - a.questions)
    .slice(0, 10);

  const answered = forms.filter((form) => (form.submissionCount ?? 0) > 0).length;
  const answerRate = [
    { label: "Yanıt alan", count: answered },
    { label: "Yanıt almayan", count: Math.max(0, forms.length - answered) },
  ].filter((item) => item.count > 0);

  return (
    <div className="form-analysis-grid">
      <Card title="Form Durumu" subtitle="Yayındaki ve taslak formlar">
        {statusData.length === 0 ? <Empty>Henüz form oluşturulmadı.</Empty> : <PieWithLegend data={statusData} unit="form" />}
      </Card>
      <Card title="Yanıt Alma Oranı" subtitle="En az bir yanıt alan formlar">
        {answerRate.length === 0 ? <Empty>Henüz form oluşturulmadı.</Empty> : <PieWithLegend data={answerRate} unit="form" />}
      </Card>
      <Card wide title="Formlara Göre Soru Sayısı" subtitle="Soru sayısı en fazla olan 10 form">
        {questionData.length === 0 ? <Empty>Henüz form oluşturulmadı.</Empty> : (
          <ResponsiveContainer width="100%" height={Math.max(220, questionData.length * 36)}>
            <BarChart data={questionData} layout="vertical" margin={{ top: 8, right: 30, left: 15, bottom: 0 }}>
              <CartesianGrid stroke="#edf0f2" horizontal={false} />
              <XAxis type="number" allowDecimals={false} axisLine={false} tickLine={false} tick={axisTick} />
              <YAxis type="category" dataKey="title" width={160} axisLine={false} tickLine={false} tick={{ fill: "#566474", fontSize: 11 }} />
              <Tooltip formatter={(value, name) => [value, name === "questions" ? "Soru" : "Yanıt"]} />
              <Bar dataKey="questions" fill="#08b485" radius={[0, 7, 7, 0]} barSize={14} />
              <Bar dataKey="responses" fill="#5f65e8" radius={[0, 7, 7, 0]} barSize={14} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </Card>
    </div>
  );
}

/* ---------------- Toplam Yanıt ---------------- */
function ResponsesMetric({ forms, analytics }) {
  const publishedWithAnswers = forms.filter((form) => (form.submissionCount ?? 0) > 0);
  const [formId, setFormId] = useState(() => publishedWithAnswers[0]?.id ?? "");
  const [submissions, setSubmissions] = useState([]);
  const [state, setState] = useState("idle");

  useEffect(() => {
    if (!formId) return undefined;
    let active = true;
    setState("loading");
    fetchSubmissions(formId)
      .then((items) => { if (active) { setSubmissions(items); setState("ready"); } })
      .catch(() => active && setState("error"));
    return () => { active = false; };
  }, [formId]);

  const selectedForm = forms.find((form) => String(form.id) === String(formId));
  const questionStats = useMemo(() => fieldsOf(selectedForm).map((field) => {
    const values = submissions.map((submission) => submission.answers?.[field.id]).filter((value) => value !== undefined && value !== null && value !== "");
    if (field.type === "multiple_choice") {
      const counts = new Map((field.options || []).map((option) => [option, 0]));
      values.flat().forEach((value) => counts.set(String(value), (counts.get(String(value)) || 0) + 1));
      return { field, answered: values.length, options: [...counts].map(([label, count]) => ({ label, count })) };
    }
    return { field, answered: values.length };
  }), [selectedForm, submissions]);

  const performance = (analytics?.formsPerformance || []).filter((item) => item.submissionCount > 0);

  return (
    <div className="form-analysis-grid">
      <Card wide title="Formlara Göre Yanıt Sayısı" subtitle="Tüm formlardan gelen yanıtların dağılımı">
        {performance.length === 0 ? <Empty>Henüz form yanıtı bulunmuyor.</Empty> : (
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={performance} margin={{ top: 10, right: 16, left: -14, bottom: 4 }}>
              <CartesianGrid stroke="#edf0f2" vertical={false} />
              <XAxis dataKey="title" axisLine={false} tickLine={false} tick={axisTick} interval={0} tickFormatter={(value) => (value.length > 14 ? `${value.slice(0, 13)}…` : value)} />
              <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={axisTick} />
              <Tooltip formatter={(value) => [`${value} yanıt`, "Yanıt"]} />
              <Bar dataKey="submissionCount" radius={[7, 7, 0, 0]} barSize={34}>
                {performance.map((item, index) => <Cell key={item.id} fill={COLORS[index % COLORS.length]} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )}
      </Card>

      <article className="form-analysis-card form-analysis-card--full">
        <div className="form-analysis-card__heading">
          <div><h2>Soru Bazında Yanıtlar</h2><p>Seçilen formun sorularına verilen cevapların dağılımı</p></div>
          <select className="form-analysis-select" value={formId} onChange={(event) => setFormId(event.target.value)} aria-label="Analiz edilecek form">
            {!publishedWithAnswers.length && <option value="">Yanıt alan form yok</option>}
            {publishedWithAnswers.map((form) => <option key={form.id} value={form.id}>{form.title} ({form.submissionCount})</option>)}
          </select>
        </div>
        {!formId && <Empty>Soru analizi için yanıt almış bir form bulunmuyor.</Empty>}
        {state === "loading" && <Empty>Yanıtlar yükleniyor…</Empty>}
        {state === "error" && <Empty>Yanıtlar yüklenemedi.</Empty>}
        {state === "ready" && (
          <div className="form-analysis-questions">
            {questionStats.length === 0 && <Empty>Bu formda soru bulunmuyor.</Empty>}
            {questionStats.map(({ field, answered, options }) => (
              <div className="form-analysis-question" key={field.id}>
                <div className="form-analysis-question__head">
                  <strong>{field.label}</strong>
                  <span>{answered} / {submissions.length} yanıt · %{submissions.length ? Math.round((answered / submissions.length) * 100) : 0}</span>
                </div>
                {options ? (
                  <ResponsiveContainer width="100%" height={Math.max(90, options.length * 34)}>
                    <BarChart data={options} layout="vertical" margin={{ top: 4, right: 30, left: 10, bottom: 0 }}>
                      <XAxis type="number" hide allowDecimals={false} />
                      <YAxis type="category" dataKey="label" width={140} axisLine={false} tickLine={false} tick={{ fill: "#566474", fontSize: 11 }} />
                      <Tooltip formatter={(value) => [`${value} kişi`, "Seçim"]} />
                      <Bar dataKey="count" radius={[0, 6, 6, 0]} barSize={16} label={{ position: "right", fill: "#566474", fontSize: 11 }}>
                        {options.map((option, index) => <Cell key={option.label} fill={COLORS[index % COLORS.length]} />)}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="form-analysis-progress"><i style={{ width: `${submissions.length ? (answered / submissions.length) * 100 : 0}%` }} /></div>
                )}
              </div>
            ))}
          </div>
        )}
      </article>
    </div>
  );
}

/* ---------------- Son 30 Gün ---------------- */
function Last30Metric({ forms }) {
  const [submissions, setSubmissions] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const targets = forms.filter((form) => (form.submissionCount ?? 0) > 0).slice(0, 10);
    Promise.all(targets.map((form) => fetchSubmissions(form.id, 2).then((items) => items.map((item) => ({ ...item, formTitle: form.title })))))
      .then((groups) => active && setSubmissions(groups.flat()))
      .catch(() => active && setError("Yanıtlar yüklenemedi."));
    return () => { active = false; };
  }, [forms]);

  const { daily, weekday, byForm, total } = useMemo(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - 29);
    const days = Array.from({ length: 30 }, (_, index) => {
      const date = new Date(start);
      date.setDate(start.getDate() + index);
      return { key: date.toDateString(), label: date.toLocaleDateString("tr-TR", { day: "2-digit", month: "short" }), count: 0 };
    });
    const dayIndex = new Map(days.map((day, index) => [day.key, index]));
    const weekdays = WEEKDAYS.map((label) => ({ label, count: 0 }));
    const perForm = new Map();
    let count = 0;
    (submissions || []).forEach((submission) => {
      const date = submittedAt(submission);
      if (Number.isNaN(date.getTime()) || date < start) return;
      const index = dayIndex.get(new Date(date.getFullYear(), date.getMonth(), date.getDate()).toDateString());
      if (index === undefined) return;
      days[index].count += 1;
      weekdays[(date.getDay() + 6) % 7].count += 1;
      perForm.set(submission.formTitle, (perForm.get(submission.formTitle) || 0) + 1);
      count += 1;
    });
    return { daily: days, weekday: weekdays, byForm: [...perForm].map(([label, value]) => ({ label, count: value })), total: count };
  }, [submissions]);

  if (error) return <p className="forms-management-error" role="alert">{error}</p>;
  if (!submissions) return <div className="forms-management-empty">Son 30 günün yanıtları yükleniyor...</div>;

  return (
    <div className="form-analysis-grid">
      <Card wide title="Günlük Yanıtlar" subtitle={`Son 30 günde toplam ${total} yanıt`}>
        {total === 0 ? <Empty>Son 30 günde yanıt alınmadı.</Empty> : (
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={daily} margin={{ top: 14, right: 18, left: -18, bottom: 4 }}>
              <CartesianGrid stroke="#edf0f2" vertical={false} />
              <XAxis dataKey="label" axisLine={false} tickLine={false} tick={axisTick} interval={4} />
              <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={axisTick} />
              <Tooltip formatter={(value) => [`${value} yanıt`, "Yanıt"]} />
              <Line type="monotone" dataKey="count" stroke="#08b485" strokeWidth={3} dot={false} activeDot={{ r: 5 }} />
            </LineChart>
          </ResponsiveContainer>
        )}
      </Card>
      <Card title="Haftanın Günlerine Göre" subtitle="Yanıtların gün dağılımı">
        {total === 0 ? <Empty>Veri yok.</Empty> : (
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={weekday} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <CartesianGrid stroke="#edf0f2" vertical={false} />
              <XAxis dataKey="label" axisLine={false} tickLine={false} tick={axisTick} />
              <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={axisTick} />
              <Tooltip formatter={(value) => [`${value} yanıt`, "Yanıt"]} />
              <Bar dataKey="count" fill="#5f65e8" radius={[6, 6, 0, 0]} barSize={22} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </Card>
      <Card title="Formlara Göre" subtitle="Son 30 günde yanıt alan formlar">
        {byForm.length === 0 ? <Empty>Veri yok.</Empty> : <PieWithLegend data={byForm} unit="yanıt" />}
      </Card>
    </div>
  );
}

function PieWithLegend({ data, unit }) {
  return (
    <div className="form-analysis-pie">
      <ResponsiveContainer width="55%" height={220}>
        <PieChart>
          <Pie data={data} dataKey="count" nameKey="label" innerRadius={50} outerRadius={82} paddingAngle={3}>
            {data.map((item, index) => <Cell key={item.label} fill={COLORS[index % COLORS.length]} />)}
          </Pie>
          <Tooltip formatter={(value) => [`${value} ${unit}`, ""]} />
        </PieChart>
      </ResponsiveContainer>
      <div className="form-analysis-legend">
        {data.map((item, index) => <div key={item.label}><i style={{ background: COLORS[index % COLORS.length] }} /><span>{item.label}</span><strong>{item.count}</strong></div>)}
      </div>
    </div>
  );
}
