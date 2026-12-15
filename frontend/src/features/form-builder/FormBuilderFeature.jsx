import { useEffect, useState } from "react";
import { FormBuilderPage } from "./FormBuilderPage";
import FormLibrary from "./FormLibrary";
import "./form-builder.css";

const openFormId = () => window.location.hash.startsWith("#forms/") ? decodeURIComponent(window.location.hash.slice("#forms/".length)) : null;

/** #forms form listesini, #forms/<kimlik> o formun düzenleyicisini açar. */
export default function FormBuilderFeature() {
  const [formId, setFormId] = useState(openFormId);
  const [created, setCreated] = useState(null);
  const [tab, setTab] = useState("edit");

  useEffect(() => {
    const onHashChange = () => { setFormId(openFormId()); document.documentElement.scrollTop = 0; };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  function open(id, nextTab = "edit") {
    setTab(nextTab);
    window.location.hash = `forms/${encodeURIComponent(id)}`;
  }

  if (!formId) {
    return <FormLibrary onOpen={open} onCreate={(schema) => { setCreated(schema); open(schema.id); }} />;
  }
  return <FormBuilderPage
    key={formId}
    clientFormId={formId}
    template={created?.id === formId ? created : null}
    initialTab={tab}
    onBack={() => { window.location.hash = "forms"; }}
  />;
}
