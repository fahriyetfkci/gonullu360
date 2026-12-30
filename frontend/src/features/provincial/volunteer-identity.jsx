import React from "react";
import "./volunteer-identity.css";

const colors = ["#5266d4", "#a92066", "#087d70", "#7851bb", "#1b729b", "#ad4f25", "#487435"];

export function initials(name) {
  const words = name.trim().split(/\s+/u).filter(Boolean);
  const parts = words.length > 1 ? [words[0], words.at(-1)] : words;
  return parts.map(word => Array.from(word)[0]).join("").toLocaleUpperCase("tr-TR") || "?";
}

export function volunteerProfileHref(id) {
  return "#volunteer/" + encodeURIComponent(id);
}

export function VolunteerAvatar({ volunteer, className = "" }) {
  const color = colors[(Math.imul(volunteer.id, 2654435761) >>> 0) % colors.length];
  return <span className={"volunteer-avatar " + className} style={{ backgroundColor: color }} aria-hidden="true">
    {initials(volunteer.name)}
  </span>;
}
