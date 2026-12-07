import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import API, { resolvePhotoUrl } from "../api";
import { useTheme } from "../context/ThemeContext";
import {
  Globe, History, Save, Plus, Trash2, Upload, Image as ImageIcon, FileText, X, Shuffle, RotateCcw, Check, Search, RotateCw,
} from "lucide-react";
import {
  Screen, PageHeader, Button, Badge, Skeleton, EmptyState, Toast, ThemeToggle, PageOverlay, ConfirmProvider, useConfirm,
} from "../components/dashboard/DashboardKit";

// Field components report upload errors through the page toast.
const NotifyCtx = createContext(() => {});

/* =========================================================
   SECTION REGISTRY
   One entry per editable area of the public website. This is the
   single place that defines what an admin can edit — adding a new
   editable field/section later means adding an entry here AND a
   matching section_key in the backend (routes/website.js
   VALID_SECTIONS + utils/ensureSchema.js default seed).

   Field types: "text" | "textarea" | "number" | "checkbox" |
   "image" | "select" (needs `options`).

   kind "list": a top-level array.
     - itemType "string": each item is plain text (e.g. announcements).
     - itemType "object": each item has itemFields (e.g. news).
   kind "object": a top-level object with `fields`, and optionally
     `subLists` — named nested arrays (e.g. principal.bio paragraphs,
     whyUs.items, siteMeta.socialLinks) rendered the same way a
     top-level list would be, just scoped inside the object.
========================================================= */
const ICON_OPTIONS = ["Compass", "FileText", "Users", "GraduationCap", "BookOpen", "Heart"];

const SECTIONS = [
  { key: "theme", label: "Site colour theme", kind: "theme-picker" },
  { key: "hero", label: "Hero (homepage banner)", kind: "object",
    fields: [
      { key: "kicker", label: "Kicker pill text", type: "text" },
      { key: "eyebrow", label: "Eyebrow line", type: "text" },
      { key: "headline", label: "Headline (blank line = line break)", type: "textarea" },
      { key: "subtitle", label: "Subtitle paragraph", type: "textarea" },
      { key: "backgroundImage", label: "Background photo (optional)", type: "image" },
    ] },
  { key: "announcements", label: "Announcement ticker", kind: "list", itemType: "string", newItem: () => "" },
  { key: "principal", label: "Principal's message", kind: "object",
    fields: [
      { key: "name", label: "Name", type: "text" },
      { key: "title", label: "Title / credentials line", type: "text" },
      { key: "yearsLabel", label: "\"Years as Principal\" badge (e.g. 15 yrs)", type: "text" },
      { key: "quote", label: "Pull-quote", type: "textarea" },
      { key: "photo", label: "Portrait photo", type: "image" },
    ],
    subLists: [{ key: "bio", label: "Bio paragraphs", itemType: "string", newItem: () => "" }] },
  { key: "stats", label: "Stats strip", kind: "list", itemType: "object", newItem: () => ({ label: "", value: 0 }),
    itemFields: [ { key: "label", label: "Label", type: "text" }, { key: "value", label: "Value", type: "number" } ] },
  { key: "milestones", label: "Milestones (our story)", kind: "list", itemType: "object", newItem: () => ({ year: "", text: "", current: false }),
    itemFields: [
      { key: "year", label: "Year", type: "text" },
      { key: "text", label: "Text", type: "textarea" },
      { key: "current", label: "Mark as current milestone", type: "checkbox" },
    ] },
  { key: "academicsIntro", label: "Academics intro", kind: "object",
    fields: [
      { key: "kicker", label: "Kicker", type: "text" },
      { key: "heading", label: "Heading", type: "text" },
      { key: "intro", label: "Intro paragraph", type: "textarea" },
    ] },
  { key: "departments", label: "Departments", kind: "list", itemType: "object", newItem: () => ({ index: "", slug: "", name: "", description: "", overview: "", staff: "" }),
    itemFields: [
      { key: "index", label: "Number (e.g. 01)", type: "text" },
      { key: "name", label: "Name", type: "text" },
      { key: "slug", label: "URL slug (e.g. sciences-mathematics — leave blank to auto-generate from name)", type: "text" },
      { key: "description", label: "Short description (shown on cards)", type: "textarea" },
      { key: "overview", label: "Full overview (shown on the department's own page)", type: "textarea" },
      { key: "staff", label: "Department staff (one name per line, optional)", type: "textarea" },
    ] },
  { key: "programmes", label: "Programmes", kind: "list", itemType: "object",
    newItem: () => ({ name: "", slug: "", duration: "", entry: "", overview: "", subjects: "", careerPathways: "", entryRequirements: "" }),
    itemFields: [
      { key: "name", label: "Programme name", type: "text" },
      { key: "slug", label: "URL slug (leave blank to auto-generate from name)", type: "text" },
      { key: "duration", label: "Duration", type: "text" },
      { key: "entry", label: "Entry requirement (short, shown in the table)", type: "text" },
      { key: "overview", label: "Overview (shown on the programme's own page)", type: "textarea" },
      { key: "subjects", label: "Subjects / specializations (one per line)", type: "textarea" },
      { key: "careerPathways", label: "Career pathways (one per line)", type: "textarea" },
      { key: "entryRequirements", label: "Entry requirements, full detail (one per line)", type: "textarea" },
    ] },
  { key: "quickLinks", label: "Quick link cards", kind: "list", itemType: "object",
    newItem: () => ({ icon: "Compass", title: "", text: "", linkHref: "", linkLabel: "" }),
    itemFields: [
      { key: "icon", label: "Icon", type: "select", options: ICON_OPTIONS },
      { key: "title", label: "Title", type: "text" },
      { key: "text", label: "Text", type: "textarea" },
      { key: "linkHref", label: "Link URL (optional)", type: "text" },
      { key: "linkLabel", label: "Link label (optional)", type: "text" },
    ] },
  { key: "whyUs", label: "Why choose us", kind: "object",
    fields: [ { key: "kicker", label: "Kicker", type: "text" }, { key: "heading", label: "Heading", type: "text" } ],
    subLists: [{ key: "items", label: "Reasons", itemType: "object", newItem: () => ({ num: "", title: "", text: "" }),
      itemFields: [
        { key: "num", label: "Number / stat (e.g. 58)", type: "text" },
        { key: "title", label: "Title", type: "text" },
        { key: "text", label: "Text", type: "textarea" },
      ] }] },
  { key: "gallery", label: "Campus gallery", kind: "list", itemType: "object",
    newItem: () => ({ label: "", image: null, tall: false, video: null }),
    itemFields: [
      { key: "label", label: "Caption / alt text", type: "text" },
      { key: "image", label: "Photo (also used as the video's cover thumbnail)", type: "image" },
      { key: "tall", label: "Tall tile (spans 2 rows in the grid)", type: "checkbox" },
      { key: "video", label: "Video clip (optional — adds a \"Watch tour\" play button on this tile)", type: "image" },
    ] },
  { key: "news", label: "News and announcements", kind: "list", itemType: "object",
    newItem: () => ({ tag: "", tagColor: "maroon", title: "", slug: "", excerpt: "", body: "", date: "", image: null }),
    itemFields: [
      { key: "title", label: "Title", type: "text" },
      { key: "slug", label: "URL slug (leave blank to auto-generate from title)", type: "text" },
      { key: "tag", label: "Tag", type: "text" },
      { key: "tagColor", label: "Tag colour", type: "select", options: ["maroon", "green", "gold"] },
      { key: "excerpt", label: "Excerpt (shown on the News list)", type: "textarea" },
      { key: "body", label: "Full article body (shown on the article's own page)", type: "textarea" },
      { key: "date", label: "Date (display text, e.g. 24 July 2026)", type: "text" },
      { key: "image", label: "Photo", type: "image" },
    ] },
  { key: "testimonials", label: "Testimonials", kind: "list", itemType: "object",
    newItem: () => ({ initials: "", quote: "", name: "", detail: "", photo: null }),
    itemFields: [
      { key: "quote", label: "Quote", type: "textarea" },
      { key: "name", label: "Name", type: "text" },
      { key: "initials", label: "Initials (used only if no photo)", type: "text" },
      { key: "detail", label: "Detail line (e.g. Diploma in Teacher Education, 2022)", type: "text" },
      { key: "photo", label: "Photo (optional — replaces the initials circle)", type: "image" },
    ] },
  { key: "partners", label: "Partner organisations", kind: "list", itemType: "string", newItem: () => "" },
  { key: "visit", label: "Plan your visit", kind: "object",
    fields: [
      { key: "kicker", label: "Kicker", type: "text" },
      { key: "heading", label: "Heading", type: "text" },
      { key: "intro", label: "Intro paragraph", type: "textarea" },
      { key: "mapImage", label: "Map / directions photo", type: "image" },
    ] },
  { key: "faqs", label: "FAQs", kind: "list", itemType: "object", newItem: () => ({ q: "", a: "" }),
    itemFields: [ { key: "q", label: "Question", type: "text" }, { key: "a", label: "Answer", type: "textarea" } ] },
  { key: "admissionSteps", label: "How to apply: steps", kind: "list", itemType: "object",
    newItem: () => ({ step: "", title: "", text: "" }),
    itemFields: [
      { key: "step", label: "Step number", type: "text" },
      { key: "title", label: "Title", type: "text" },
      { key: "text", label: "Text", type: "textarea" },
    ] },
  { key: "admissionRequirements", label: "Admission requirements", kind: "list", itemType: "string", newItem: () => "" },
  { key: "admissionsExternal", label: "Official admissions link", kind: "object",
    fields: [
      { key: "label", label: "Button label", type: "text" },
      { key: "url", label: "External admissions URL (leave blank to hide the button)", type: "text" },
      { key: "note", label: "Note shown alongside the button", type: "textarea" },
    ] },
  { key: "events", label: "Events", kind: "list", itemType: "object",
    newItem: () => ({ title: "", description: "", date: "", time: "", location: "", image: null, images: [], status: "upcoming", featured: false }),
    itemFields: [
      { key: "title", label: "Event title", type: "text" },
      { key: "description", label: "Description", type: "textarea" },
      { key: "date", label: "Date (display text, e.g. 14 November 2026)", type: "text" },
      { key: "time", label: "Time (optional)", type: "text" },
      { key: "location", label: "Location", type: "text" },
      { key: "image", label: "Cover photo (shown on the event card)", type: "image" },
      { key: "images", label: "Additional photos (shown as a gallery on the event's own page)", type: "image-list" },
      { key: "status", label: "Status", type: "select", options: ["upcoming", "past"] },
      { key: "featured", label: "Featured event", type: "checkbox" },
    ] },
  { key: "finalCta", label: "Final call-to-action banner", kind: "object",
    fields: [
      { key: "kicker", label: "Kicker", type: "text" },
      { key: "heading", label: "Heading", type: "text" },
      { key: "primaryLabel", label: "Primary button label", type: "text" },
      { key: "secondaryLabel", label: "Secondary button label", type: "text" },
    ] },
  { key: "aboutIntro", label: "About: vision and mission", kind: "object",
    fields: [
      { key: "visionHeading", label: "Vision heading", type: "text" },
      { key: "visionText", label: "Vision text", type: "textarea" },
      { key: "missionHeading", label: "Mission heading", type: "text" },
      { key: "missionText", label: "Mission text", type: "textarea" },
    ] },
  { key: "coreValues", label: "About: core values", kind: "list", itemType: "object",
    newItem: () => ({ title: "", text: "" }),
    itemFields: [ { key: "title", label: "Title", type: "text" }, { key: "text", label: "Text", type: "textarea" } ] },
  { key: "accreditations", label: "Accreditation badges", kind: "list", itemType: "string", newItem: () => "" },
  { key: "siteMeta", label: "Site identity, contact and footer", kind: "object",
    fields: [
      { key: "schoolName", label: "School name (shown in header)", type: "text" },
      { key: "tagline", label: "Tagline (shown under school name)", type: "text" },
      { key: "logoUrl", label: "Logo (optional — replaces the default crest)", type: "image" },
      { key: "addressLine1", label: "Address line 1", type: "text" },
      { key: "addressLine2", label: "Address line 2", type: "text" },
      { key: "officeHours", label: "Office hours", type: "text" },
      { key: "phone", label: "Phone", type: "text" },
      { key: "email", label: "Email", type: "text" },
      { key: "copyrightText", label: "Footer copyright line", type: "text" },
    ],
    subLists: [{ key: "socialLinks", label: "Social media links", itemType: "object",
      newItem: () => ({ platform: "F", url: "" }),
      itemFields: [
        { key: "platform", label: "Platform letter/label (e.g. F, X, Y, I)", type: "text" },
        { key: "url", label: "URL", type: "text" },
      ] }] },
  { key: "pageHeroes", label: "Inner page banners", kind: "page-heroes" },
  { key: "leadership", label: "College leadership", kind: "list", itemType: "object",
    newItem: () => ({ name: "", position: "", bio: "", qualifications: "", photo: null, size: "medium" }),
    itemFields: [
      { key: "name", label: "Name", type: "text" },
      { key: "position", label: "Position (e.g. Deputy Principal)", type: "text" },
      { key: "qualifications", label: "Qualifications (optional)", type: "text" },
      { key: "bio", label: "Short biography", type: "textarea" },
      { key: "photo", label: "Photograph", type: "image" },
      { key: "size", label: "Photo size on the Leadership page", type: "select", options: ["small", "medium", "large"] },
    ] },
  { key: "staff", label: "Department staff", kind: "list", itemType: "object",
    newItem: () => ({ name: "", position: "", department: "", bio: "", photo: null, size: "medium" }),
    itemFields: [
      { key: "name", label: "Name", type: "text" },
      { key: "position", label: "Position / title", type: "text" },
      { key: "department", label: "Department (must match a department's name exactly, so this profile shows on that department's page)", type: "text" },
      { key: "bio", label: "Short biography (optional)", type: "textarea" },
      { key: "photo", label: "Photograph", type: "image" },
      { key: "size", label: "Photo size on the department page", type: "select", options: ["small", "medium", "large"] },
    ] },
  { key: "downloads", label: "Downloads and resources", kind: "list", itemType: "object",
    newItem: () => ({ title: "", category: "General", file: null, date: "" }),
    itemFields: [
      { key: "title", label: "Document title", type: "text" },
      { key: "category", label: "Category", type: "select",
        options: ["Prospectus", "Forms", "Policies", "Handbooks", "Calendars", "General"] },
      { key: "file", label: "File (PDF, Word, or Excel)", type: "file" },
      { key: "date", label: "Date / last updated (display text)", type: "text" },
    ] },
];

const PAGE_HERO_KEYS = [
  { key: "about", label: "About page" },
  { key: "academics", label: "Academics page" },
  { key: "admissions", label: "Admissions page" },
  { key: "contact", label: "Contact page" },
  { key: "news", label: "News page" },
  { key: "programmes", label: "Programmes page" },
  { key: "departments", label: "Departments page" },
  { key: "gallery", label: "Campus gallery page" },
  { key: "events", label: "Events page" },
  { key: "downloads", label: "Downloads page" },
  { key: "leadership", label: "Leadership page" },
  { key: "faqs", label: "FAQ page" },
];

// Extensions considered a video for preview purposes — everything else
// (or an unresolvable value) is rendered as a photo. Matches the
// backend's ALLOWED_VIDEO_EXT in middleware/websitePhotoUpload.js.
const VIDEO_EXT_RE = /\.(mp4|webm|ogg|ogv|mov)(\?.*)?$/i;
const isVideoUrl = (u) => !!u && VIDEO_EXT_RE.test(u);

const MEDIA_ACCEPT = "image/jpeg,image/png,image/webp,video/mp4,video/webm,video/ogg,video/quicktime,.mov";

/* ================= MEDIA FIELD (photo OR video — e.g. hero background,
   principal photo, news thumbnails, gallery tiles/clips) ================= */
function ImageField({ label, value, onChange }) {
  const notify = useContext(NotifyCtx);
  const inputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const url = resolvePhotoUrl(value);
  const isVideo = isVideoUrl(value);

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("image", file);
      const res = await API.post("/website/upload", fd, { headers: { "Content-Type": "multipart/form-data" } });
      onChange(res.data.url);
    } catch (err) {
      notify(err?.response?.data?.message || "Upload failed", true);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="dc-field ws-field">
      <span className="dc-field-label">{label}</span>
      <div className="ws-media-row">
        {url ? (
          isVideo ? <video src={url} controls className="ws-thumb" /> : <img src={url} alt="" className="ws-thumb" />
        ) : (
          <div className="ws-thumb ws-thumb-empty"><ImageIcon size={18} /><span>None</span></div>
        )}
        <div style={{ display: "flex", flexDirection: "column", gap: 6, alignItems: "flex-start" }}>
          <input ref={inputRef} type="file" accept={MEDIA_ACCEPT} style={{ display: "none" }} onChange={handleFile} />
          <Button size="sm" Icon={Upload} loading={uploading} onClick={() => inputRef.current?.click()} disabled={uploading}>
            {uploading ? "Uploading…" : url ? "Replace" : "Upload photo or video"}
          </Button>
          {url && <Button size="sm" variant="ghost" Icon={Trash2} onClick={() => onChange(null)} disabled={uploading}>Remove</Button>}
        </div>
      </div>
    </div>
  );
}

/* ================= IMAGE LIST FIELD (multiple photos/videos — e.g. an event gallery) ================= */
function ImageListField({ label, value, onChange }) {
  const notify = useContext(NotifyCtx);
  const inputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const urls = Array.isArray(value) ? value : [];

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("image", file);
      const res = await API.post("/website/upload", fd, { headers: { "Content-Type": "multipart/form-data" } });
      onChange([...urls, res.data.url]);
    } catch (err) {
      notify(err?.response?.data?.message || "Upload failed", true);
    } finally {
      setUploading(false);
    }
  };

  const removeAt = (i) => onChange(urls.filter((_, idx) => idx !== i));

  return (
    <div className="dc-field ws-field">
      <span className="dc-field-label">{label}</span>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
        {urls.map((u, i) => (
          <div key={`${u}-${i}`} style={{ position: "relative" }}>
            {isVideoUrl(u) ? (
              <video src={resolvePhotoUrl(u)} muted playsInline className="ws-thumb" />
            ) : (
              <img src={resolvePhotoUrl(u)} alt="" className="ws-thumb" />
            )}
            <button type="button" className="ws-thumb-remove" onClick={() => removeAt(i)} aria-label="Remove item"><X size={12} /></button>
          </div>
        ))}
        <button type="button" className="ws-thumb ws-thumb-empty ws-thumb-add" onClick={() => inputRef.current?.click()} disabled={uploading}>
          {uploading ? <span>Uploading…</span> : <><Plus size={16} /><span>Add</span></>}
        </button>
      </div>
      <input ref={inputRef} type="file" accept={MEDIA_ACCEPT} style={{ display: "none" }} onChange={handleFile} />
    </div>
  );
}

/* ================= FILE FIELD (documents — PDF/Word/Excel) ================= */
function FileField({ label, value, onChange }) {
  const notify = useContext(NotifyCtx);
  const inputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const url = value ? resolvePhotoUrl(value) : null;
  const filename = value ? String(value).split("/").pop() : null;

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await API.post("/website/upload-file", fd, { headers: { "Content-Type": "multipart/form-data" } });
      onChange(res.data.url);
    } catch (err) {
      notify(err?.response?.data?.message || "File upload failed", true);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="dc-field ws-field">
      <span className="dc-field-label">{label}</span>
      <div className="ws-media-row">
        {url ? (
          <a href={url} target="_blank" rel="noopener noreferrer" className="ws-file"><FileText size={16} /><span>{filename}</span></a>
        ) : (
          <div className="ws-file ws-thumb-empty" style={{ color: "var(--text-muted)" }}><FileText size={16} /><span>No file</span></div>
        )}
        <div style={{ display: "flex", flexDirection: "column", gap: 6, alignItems: "flex-start" }}>
          <input ref={inputRef} type="file" accept=".pdf,.doc,.docx,.xls,.xlsx" style={{ display: "none" }} onChange={handleFile} />
          <Button size="sm" Icon={Upload} loading={uploading} onClick={() => inputRef.current?.click()} disabled={uploading}>
            {uploading ? "Uploading…" : url ? "Replace" : "Upload"}
          </Button>
          {url && <Button size="sm" variant="ghost" Icon={Trash2} onClick={() => onChange(null)} disabled={uploading}>Remove</Button>}
        </div>
      </div>
    </div>
  );
}

/* ================= FIELD RENDERER (single scalar/image field) ================= */
function FieldInput({ field, value, onChange }) {
  // "video" kept as an alias of "image" — ImageField accepts both photos
  // and video clips through the same shared upload endpoint.
  if (field.type === "image" || field.type === "video") return <ImageField label={field.label} value={value} onChange={onChange} />;
  if (field.type === "image-list") return <ImageListField label={field.label} value={value} onChange={onChange} />;
  if (field.type === "file") return <FileField label={field.label} value={value} onChange={onChange} />;
  if (field.type === "checkbox") {
    return (
      <label className="ws-field ws-check">
        <input type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked)} />
        {field.label}
      </label>
    );
  }
  if (field.type === "select") {
    return (
      <label className="dc-field ws-field">
        <span className="dc-field-label">{field.label}</span>
        <select className="dc-select" value={value ?? field.options[0]} onChange={(e) => onChange(e.target.value)}>
          {field.options.map((opt) => (
            <option key={opt} value={opt}>{opt}</option>
          ))}
        </select>
      </label>
    );
  }
  if (field.type === "textarea") {
    return (
      <label className="dc-field ws-field ws-wide">
        <span className="dc-field-label">{field.label}</span>
        <textarea className="dc-input dc-textarea" value={value ?? ""} onChange={(e) => onChange(e.target.value)} />
      </label>
    );
  }
  if (field.type === "number") {
    return (
      <label className="dc-field ws-field">
        <span className="dc-field-label">{field.label}</span>
        <input type="number" className="dc-input dc-num" value={value ?? 0} onChange={(e) => onChange(Number(e.target.value))} />
      </label>
    );
  }
  return (
    <label className="dc-field ws-field">
      <span className="dc-field-label">{field.label}</span>
      <input type="text" className="dc-input" value={value ?? ""} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

/* ================= STRING LIST (top-level or sub-list) ================= */
function StringListEditor({ items, onChange, newItem }) {
  const list = items || [];
  return (
    <div style={{ display: "grid", gap: 8 }}>
      {list.map((item, i) => (
        <div key={i} style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
          <span className="ws-index">{i + 1}</span>
          <textarea className="dc-input dc-textarea" style={{ flex: 1, minHeight: 56 }} value={item} onChange={(e) => onChange(list.map((v, idx) => (idx === i ? e.target.value : v)))} aria-label={`Item ${i + 1}`} />
          <Button size="sm" variant="ghost" Icon={Trash2} aria-label={`Remove item ${i + 1}`} title="Remove" onClick={() => onChange(list.filter((_, idx) => idx !== i))} />
        </div>
      ))}
      {!list.length && <div className="dc-muted" style={{ fontSize: 13 }}>No items yet.</div>}
      <div><Button size="sm" Icon={Plus} onClick={() => onChange([...list, newItem()])}>Add item</Button></div>
    </div>
  );
}

/* ================= OBJECT LIST (top-level or sub-list) ================= */
function ObjectListEditor({ items, itemFields, onChange, newItem }) {
  const list = items || [];
  const updateItem = (i, fieldKey, value) =>
    onChange(list.map((it, idx) => (idx === i ? { ...it, [fieldKey]: value } : it)));
  const titleOf = (item) => item?.title || item?.name || item?.label || item?.q || item?.year || "";

  return (
    <div style={{ display: "grid", gap: 12 }}>
      {list.map((item, i) => (
        <div key={i} className="ws-item">
          <div className="ws-item-head">
            <span className="ws-index">{i + 1}</span>
            <span className="ws-item-title">{titleOf(item) || <span className="dc-muted">Untitled</span>}</span>
            <Button size="sm" variant="ghost" Icon={Trash2} onClick={() => onChange(list.filter((_, idx) => idx !== i))}>Remove</Button>
          </div>
          <div className="ws-fields">
            {itemFields.map((f) => (
              <FieldInput key={f.key} field={f} value={item?.[f.key]} onChange={(v) => updateItem(i, f.key, v)} />
            ))}
          </div>
        </div>
      ))}
      {!list.length && <div className="dc-muted" style={{ fontSize: 13 }}>No items yet.</div>}
      <div><Button size="sm" Icon={Plus} onClick={() => onChange([...list, newItem()])}>Add item</Button></div>
    </div>
  );
}

/* ================= LIST SECTION (top-level "list" kind) ================= */
function ListSection({ section, data, onChange }) {
  if (section.itemType === "string") {
    return <StringListEditor items={data} onChange={onChange} newItem={section.newItem} />;
  }
  return <ObjectListEditor items={data} itemFields={section.itemFields} onChange={onChange} newItem={section.newItem} />;
}

/* ================= OBJECT SECTION (top-level "object" kind, with optional subLists) ================= */
function ObjectSection({ section, data, onChange }) {
  const obj = data || {};
  const updateField = (fieldKey, value) => onChange({ ...obj, [fieldKey]: value });

  return (
    <div style={{ display: "grid", gap: 22 }}>
      <div className="ws-fields">
        {section.fields.map((f) => (
          <FieldInput key={f.key} field={f} value={obj[f.key]} onChange={(v) => updateField(f.key, v)} />
        ))}
      </div>
      {(section.subLists || []).map((sl) => (
        <div key={sl.key}>
          <h3 className="ws-sub-title">{sl.label}</h3>
          {sl.itemType === "string" ? (
            <StringListEditor items={obj[sl.key]} onChange={(v) => updateField(sl.key, v)} newItem={sl.newItem} />
          ) : (
            <ObjectListEditor items={obj[sl.key]} itemFields={sl.itemFields} onChange={(v) => updateField(sl.key, v)} newItem={sl.newItem} />
          )}
        </div>
      ))}
    </div>
  );
}

/* ================= PAGE HEROES (special-cased: fixed named sub-forms, not a repeatable list) ================= */
const PAGE_HERO_FIELDS = [
  { key: "eyebrow", label: "Eyebrow", type: "text" },
  { key: "title", label: "Title", type: "text" },
  { key: "lead", label: "Lead paragraph (optional)", type: "textarea" },
  { key: "background", label: "Banner background photo or video (optional)", type: "image" },
];
function PageHeroesSection({ data, onChange }) {
  const obj = data || {};
  return (
    <div style={{ display: "grid", gap: 12 }}>
      {PAGE_HERO_KEYS.map((p) => (
        <div key={p.key} className="ws-item">
          <div className="ws-item-head"><span className="ws-item-title">{p.label}</span></div>
          <div className="ws-fields">
            {PAGE_HERO_FIELDS.map((f) => (
              <FieldInput
                key={f.key}
                field={f}
                value={obj[p.key]?.[f.key]}
                onChange={(v) => onChange({ ...obj, [p.key]: { ...(obj[p.key] || {}), [f.key]: v } })}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

// Mirrors asumbi-website-main/lib/theme-presets.ts — only the label
// + two preview swatch colors are needed here since the admin just
// stores a presetKey; the Next.js site owns the actual full CSS
// variable definitions for each preset. Keep this list's keys in
// sync with that file if a preset is added, renamed, or removed.
const THEME_PRESETS = [
  { key: "default", label: "Maroon & Gold", primary: "#7A1E29", accent: "#C9A227" },
  { key: "forest", label: "Forest & Gold", primary: "#1E5C36", accent: "#C9A227" },
  { key: "navy", label: "Navy & Gold", primary: "#1E3A66", accent: "#C9A227" },
  { key: "burgundy_sage", label: "Burgundy & Sage", primary: "#7A1E29", accent: "#7E9A6D" },
  { key: "charcoal_copper", label: "Charcoal & Copper", primary: "#3D3D3D", accent: "#C9713E" },
  { key: "indigo_amber", label: "Indigo & Amber", primary: "#3A2E85", accent: "#E0A526" },
];
const DEFAULT_THEME_PRESET_KEY = "default";

function ThemePickerSection({ data, onChange }) {
  const obj = data || {};
  const current = obj.presetKey || DEFAULT_THEME_PRESET_KEY;

  const randomize = () => {
    // Picks from every OTHER preset first so clicking Randomize
    // always visibly changes something; only falls back to the full
    // list (which could re-pick the current one) if that's somehow
    // the only option.
    const others = THEME_PRESETS.filter((p) => p.key !== current);
    const pool = others.length > 0 ? others : THEME_PRESETS;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    onChange({ ...obj, presetKey: pick.key });
  };

  return (
    <div>
      <p className="dc-muted" style={{ fontSize: 13.5, margin: "0 0 14px" }}>
        The colour theme for the whole public website: buttons, headers and badges all follow it. Pick a swatch, then select Save.
      </p>
      <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
        <Button size="sm" Icon={RotateCcw} onClick={() => onChange({ ...obj, presetKey: DEFAULT_THEME_PRESET_KEY })} disabled={current === DEFAULT_THEME_PRESET_KEY}>
          Reset to default
        </Button>
        <Button size="sm" Icon={Shuffle} onClick={randomize}>Random</Button>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: 12 }}>
        {THEME_PRESETS.map((p) => {
          const selected = p.key === current;
          return (
            <button
              key={p.key}
              type="button"
              onClick={() => onChange({ ...obj, presetKey: p.key })}
              className="ws-swatch"
              aria-pressed={selected}
            >
              <span style={{ display: "flex", gap: 6 }}>
                {/* Preset colours are data (the public site's palette), not UI colours. */}
                <span className="ws-chip" style={{ background: p.primary }} />
                <span className="ws-chip" style={{ background: p.accent }} />
              </span>
              <span style={{ fontSize: 13.5, fontWeight: 500 }}>{p.label}</span>
              {selected && <span style={{ position: "absolute", top: 10, right: 10 }}><Badge tone="success">Current</Badge></span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ================= PAGE ================= */
export default function Website() {
  return (
    <ConfirmProvider>
      <WebsiteInner />
    </ConfirmProvider>
  );
}

function WebsiteInner() {
  const { theme, toggleTheme } = useTheme();
  const askConfirm = useConfirm();
  const [railFilter, setRailFilter] = useState("");

  const [activeKey, setActiveKey] = useState(SECTIONS[0].key);
  const [data, setData] = useState({});
  const [meta, setMeta] = useState({});
  const [loadedKeys, setLoadedKeys] = useState({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyVersions, setHistoryVersions] = useState([]);
  const [restoringId, setRestoringId] = useState(null);

  const activeSection = SECTIONS.find((s) => s.key === activeKey);

  const notify = (msg, isError = false) => {
    setToast({ msg, type: isError ? "error" : "success", id: Date.now() });
    setTimeout(() => setToast(null), 3200);
  };

  const emptyValueFor = (section) => {
    if (section.kind === "list") return [];
    return {};
  };

  const loadSection = async (key) => {
    setLoading(true);
    try {
      const res = await API.get(`/website/${key}`);
      const section = SECTIONS.find((s) => s.key === key);
      setData((prev) => ({ ...prev, [key]: res.data?.content ?? emptyValueFor(section) }));
      setMeta((prev) => ({ ...prev, [key]: { updated_by_name: res.data?.updated_by_name, updated_at: res.data?.updated_at } }));
      setLoadedKeys((prev) => ({ ...prev, [key]: true }));
    } catch (err) {
      notify(err?.response?.data?.message || "Failed to load section", true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!loadedKeys[activeKey]) loadSection(activeKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeKey]);

  const setSectionData = (key, value) => setData((prev) => ({ ...prev, [key]: value }));

  const saveSection = async (key) => {
    setSaving(true);
    try {
      await API.put(`/website/${key}`, { content: data[key] });
      notify("Saved. Live on the website within about a minute.");
      loadSection(key);
    } catch (err) {
      notify(err?.response?.data?.message || "Save failed", true);
    } finally {
      setSaving(false);
    }
  };

  const openHistory = async () => {
    setHistoryOpen(true);
    setHistoryLoading(true);
    try {
      const res = await API.get(`/website/${activeKey}/history`);
      setHistoryVersions(res.data?.versions || []);
    } catch (err) {
      notify(err?.response?.data?.message || "Failed to load history", true);
      setHistoryVersions([]);
    } finally {
      setHistoryLoading(false);
    }
  };

  const restoreVersion = async (id) => {
    if (!(await askConfirm("Restore this version? It replaces the current content of this section. The restore is saved as a new version, so you can undo it from History.", { confirmLabel: "Restore" }))) return;
    setRestoringId(id);
    try {
      await API.post(`/website/${activeKey}/restore/${id}`);
      notify("Restored. Live on the website within about a minute.");
      setHistoryOpen(false);
      loadSection(activeKey);
    } catch (err) {
      notify(err?.response?.data?.message || "Restore failed", true);
    } finally {
      setRestoringId(null);
    }
  };

  const renderActiveSection = () => {
    if (!loadedKeys[activeKey]) return (
      <div style={{ display: "grid", gap: 14 }}>{[0, 1, 2, 3].map((i) => <Skeleton key={i} h={i % 2 ? 80 : 40} />)}</div>
    );
    const value = data[activeKey];
    const onChange = (v) => setSectionData(activeKey, v);

    if (activeSection.kind === "page-heroes") return <PageHeroesSection data={value} onChange={onChange} />;
    if (activeSection.kind === "theme-picker") return <ThemePickerSection data={value} onChange={onChange} />;
    if (activeSection.kind === "list") return <ListSection section={activeSection} data={value} onChange={onChange} />;
    return <ObjectSection section={activeSection} data={value} onChange={onChange} />;
  };

  const activeMeta = meta[activeKey];
  const railSections = useMemo(
    () => SECTIONS.filter((s) => s.label.toLowerCase().includes(railFilter.toLowerCase())),
    [railFilter]
  );

  return (
    <NotifyCtx.Provider value={notify}>
      <Screen>
        <style>{WS_CSS}</style>
        <Toast toast={toast} />

        <PageHeader
          title="Website content"
          Icon={Globe}
          desc="Changes here, including photos, go live on the public website within about a minute. Menus and page routing aren't editable here."
          actions={<ThemeToggle theme={theme} onToggle={toggleTheme} />}
        />

        <div className="ws-layout">
          <nav className="dc-panel ws-rail" aria-label="Website sections">
            <div className="dc-input-wrap" style={{ marginBottom: 8 }}>
              <Search size={14} />
              <input className="dc-input" value={railFilter} onChange={(e) => setRailFilter(e.target.value)} placeholder="Find a section" aria-label="Find a section" style={{ height: 34 }} />
            </div>
            {railSections.map((s) => (
              <button key={s.key} type="button" className="ws-rail-item" aria-current={activeKey === s.key ? "page" : undefined} onClick={() => setActiveKey(s.key)}>
                {s.label}
              </button>
            ))}
            {!railSections.length && <div className="dc-muted" style={{ fontSize: 12.5, padding: "8px 10px" }}>No matching section.</div>}
          </nav>

          <section className="dc-panel" style={{ minWidth: 0 }}>
            <div className="dc-panel-head ws-sticky">
              <div style={{ minWidth: 0 }}>
                <h2 className="dc-panel-title">{activeSection.label}</h2>
                <p className="dc-panel-desc">
                  {activeMeta?.updated_at
                    ? <>Last saved {new Date(activeMeta.updated_at).toLocaleString()}{activeMeta.updated_by_name ? ` by ${activeMeta.updated_by_name}` : ""}</>
                    : "Not saved yet"}
                </p>
              </div>
              <div className="dc-panel-actions" style={{ display: "flex", gap: 8 }}>
                <Button Icon={History} onClick={openHistory} disabled={loading}>History</Button>
                <Button variant="primary" Icon={Save} loading={saving} onClick={() => saveSection(activeKey)} disabled={saving || loading}>
                  {saving ? "Saving…" : "Save"}
                </Button>
              </div>
            </div>
            <div className="dc-panel-body" style={{ paddingTop: 20 }}>
              {renderActiveSection()}
            </div>
          </section>
        </div>

        {historyOpen && (
          <PageOverlay
            title={`History: ${activeSection.label}`}
            desc="The last saved versions of this section. Restoring replaces the current content and is saved as a new version, so it can be undone."
            Icon={History}
            onClose={() => setHistoryOpen(false)}
            backLabel="Back to editor"
          >
            <div>
              {historyLoading ? (
                <div style={{ display: "grid", gap: 10 }}>{[0, 1, 2].map((i) => <Skeleton key={i} h={44} />)}</div>
              ) : historyVersions.length === 0 ? (
                <EmptyState Icon={History} title="No saved history yet" hint="Every save of this section is kept here." />
              ) : (
                <div className="dc-list">
                  {historyVersions.map((v, i) => (
                    <div key={v.id} className="dc-list-row">
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="dc-list-title dc-num" style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          {new Date(v.updated_at).toLocaleString()}
                          {i === 0 && <Badge tone="success">Current</Badge>}
                        </div>
                        <div className="dc-list-sub">{v.updated_by_name || "Unknown"}</div>
                      </div>
                      <Button
                        size="sm"
                        Icon={i === 0 ? Check : RotateCw}
                        loading={restoringId === v.id}
                        onClick={() => restoreVersion(v.id)}
                        disabled={restoringId === v.id || i === 0}
                        title={i === 0 ? "This is already the current version" : "Restore this version"}
                      >
                        {restoringId === v.id ? "Restoring…" : i === 0 ? "Current" : "Restore"}
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </PageOverlay>
        )}
      </Screen>
    </NotifyCtx.Provider>
  );
}

const WS_CSS = `
  .ws-layout { display: grid; grid-template-columns: 260px minmax(0, 1fr); gap: 20px; align-items: start; }
  @media (max-width: 900px) { .ws-layout { grid-template-columns: minmax(0, 1fr); } .ws-rail { position: static !important; max-height: 280px !important; } }
  .ws-rail { padding: 10px; position: sticky; top: calc(var(--sticky-top, var(--navbar-h, 0px)) + 16px); max-height: calc(100vh - var(--sticky-top, var(--navbar-h, 0px)) - 32px); overflow-y: auto; display: flex; flex-direction: column; gap: 2px; }
  .ws-rail-item { text-align: left; padding: 8px 10px; border: 0; border-radius: var(--radius-sm); background: transparent; color: var(--text-secondary); font: inherit; font-size: 13.5px; cursor: pointer; }
  .ws-rail-item:hover { background: var(--hover); color: var(--text); }
  .ws-rail-item[aria-current='page'] { background: var(--primary-tint); color: var(--primary); font-weight: 500; }
  .ws-sticky { position: sticky; top: var(--sticky-top, var(--navbar-h, 0px)); z-index: 2; background: var(--card); padding-bottom: 14px; border-bottom: 1px solid var(--border); border-radius: var(--radius) var(--radius) 0 0; }
  .ws-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
  @media (max-width: 760px) { .ws-fields { grid-template-columns: minmax(0, 1fr); } }
  .ws-fields > .ws-wide { grid-column: 1 / -1; }
  .ws-check { display: flex; align-items: center; gap: 8px; font-size: 13.5px; color: var(--text-secondary); align-self: end; min-height: 38px; }
  .ws-check input { accent-color: var(--primary); width: 16px; height: 16px; }
  .ws-item { border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 14px; background: var(--card); }
  .ws-item-head { display: flex; align-items: center; gap: 10px; margin-bottom: 14px; }
  .ws-item-title { flex: 1; min-width: 0; font-size: 13.5px; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .ws-index { width: 24px; height: 24px; border-radius: 6px; background: var(--hover); color: var(--text-muted); display: grid; place-items: center; font-size: 12px; font-weight: 500; flex-shrink: 0; font-variant-numeric: tabular-nums; margin-top: 2px; }
  .ws-sub-title { margin: 0 0 10px; font-size: 14px; font-weight: 600; color: var(--text); }
  .ws-media-row { display: flex; gap: 12px; align-items: flex-start; }
  .ws-thumb { width: 104px; height: 76px; object-fit: cover; border-radius: var(--radius-sm); border: 1px solid var(--border); background: var(--hover); display: block; }
  .ws-thumb-empty { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; color: var(--text-muted); font-size: 12px; border-style: dashed; }
  .ws-thumb-add { cursor: pointer; font: inherit; font-size: 12px; }
  .ws-thumb-add:hover:not(:disabled) { color: var(--text); border-color: var(--border-strong); }
  .ws-thumb-remove { position: absolute; top: -6px; right: -6px; width: 20px; height: 20px; border-radius: 50%; border: 1px solid var(--border); background: var(--card); color: var(--text-secondary); display: grid; place-items: center; cursor: pointer; padding: 0; box-shadow: var(--shadow-sm); }
  .ws-thumb-remove:hover { color: var(--destructive); }
  .ws-file { display: flex; align-items: center; gap: 8px; width: 240px; min-height: 76px; padding: 10px 12px; border-radius: var(--radius-sm); border: 1px solid var(--border); background: var(--hover); color: var(--primary); font-size: 13px; text-decoration: none; word-break: break-all; box-sizing: border-box; }
  .ws-swatch { position: relative; display: flex; flex-direction: column; align-items: flex-start; gap: 10px; padding: 14px; border-radius: var(--radius-sm); border: 1px solid var(--border); background: var(--card); color: var(--text); cursor: pointer; text-align: left; font: inherit; }
  .ws-swatch:hover { border-color: var(--border-strong); }
  .ws-swatch[aria-pressed='true'] { border-color: var(--primary); box-shadow: 0 0 0 3px var(--primary-tint); }
  .ws-chip { width: 28px; height: 28px; border-radius: 50%; box-shadow: inset 0 0 0 1px rgb(0 0 0 / .1); }
`;
