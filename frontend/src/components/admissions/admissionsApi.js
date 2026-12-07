/* Admissions API helpers (backend: routes/admissions.js). Kept out of the .jsx files so they only export components. */
import API from "../../api";

export const ADM_BASE = "/admissions";

export const errMsg = (e, fallback = "Something went wrong. Try again.") =>
  e?.response?.data?.message || e?.message || fallback;

export const EMPTY_ADMISSION = {
  name: "", gender: "", date_of_birth: "", birth_cert_no: "", national_id: "", upi_no: "", assessmentNumber: "",
  nationality: "Kenyan", religion: "",
  number_mode: "auto", admissionNo: "", admission_date: new Date().toISOString().slice(0, 10),
  studentClass: "", yearOfStudy: "", previous_school: "", entry_index_no: "", entry_marks: "",
  residence: "day", hostel_id: "", room_id: "", bed_no: "",
  phone: "", email: "",
  guardian1_name: "", guardian1_relationship: "Mother", guardian1_phone: "", guardian1_alt_phone: "", guardian1_email: "",
  guardian1_id_no: "", guardian1_occupation: "",
  guardian2_name: "", guardian2_relationship: "", guardian2_phone: "",
  home_address: "", county: "", sub_county: "",
  medical_conditions: "", allergies: "", special_needs: "", blood_group: "", notes: "",
};

export const RELATIONSHIPS = ["Mother", "Father", "Guardian", "Grandparent", "Sibling", "Uncle", "Aunt", "Sponsor", "Other"];
export const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
export const KENYA_COUNTIES = [
  "Baringo", "Bomet", "Bungoma", "Busia", "Elgeyo-Marakwet", "Embu", "Garissa", "Homa Bay", "Isiolo", "Kajiado", "Kakamega", "Kericho",
  "Kiambu", "Kilifi", "Kirinyaga", "Kisii", "Kisumu", "Kitui", "Kwale", "Laikipia", "Lamu", "Machakos", "Makueni", "Mandera", "Marsabit",
  "Meru", "Migori", "Mombasa", "Murang'a", "Nairobi", "Nakuru", "Nandi", "Narok", "Nyamira", "Nyandarua", "Nyeri", "Samburu", "Siaya",
  "Taita-Taveta", "Tana River", "Tharaka-Nithi", "Trans Nzoia", "Turkana", "Uasin Gishu", "Vihiga", "Wajir", "West Pokot",
];

/** "Form 3 East" -> 3, "Grade 10" -> 10, "Year 1" -> 1 (a hint for Year of study; the user can change it). */
export const yearFromClass = (name = "") => {
  const m = String(name).match(/(\d{1,2})/);
  const n = m ? parseInt(m[1], 10) : NaN;
  return n >= 1 && n <= 12 ? String(n) : "";
};

export const hostelGenderLabel = (g) => (g === "male" ? "Boys" : g === "female" ? "Girls" : "Mixed");
export const fitsGender = (hostel, gender) =>
  !hostel || hostel.gender === "mixed" || !gender || (hostel.gender === "male" && gender === "Male") || (hostel.gender === "female" && gender === "Female");

export const fetchMeta = () => API.get(`${ADM_BASE}/meta`).then((r) => r.data);
export const admit = (fd) => API.post(ADM_BASE, fd, { headers: { "Content-Type": "multipart/form-data" } }).then((r) => r.data);
export const listAdmissions = (params) => API.get(ADM_BASE, { params }).then((r) => r.data.students || []);
export const getAdmission = (id) => API.get(`${ADM_BASE}/${id}`).then((r) => r.data.student);
export const updateAdmission = (id, body) => API.put(`${ADM_BASE}/${id}`, body).then((r) => r.data.student);
export const assignNumber = (id, body) => API.post(`${ADM_BASE}/${id}/admission-number`, body).then((r) => r.data);
export const allocate = (id, body) => API.put(`${ADM_BASE}/${id}/allocation`, body).then((r) => r.data.allocation);
export const vacate = (id) => API.delete(`${ADM_BASE}/${id}/allocation`).then((r) => r.data);
export const saveSettings = (body) => API.put(`${ADM_BASE}/settings`, body).then((r) => r.data);
export const listHostels = () => API.get(`${ADM_BASE}/hostels/list`).then((r) => r.data.hostels || []);
export const saveHostel = (id, body) => (id ? API.put(`${ADM_BASE}/hostels/${id}`, body) : API.post(`${ADM_BASE}/hostels/list`, body)).then((r) => r.data);
export const addRooms = (hid, body) => API.post(`${ADM_BASE}/hostels/${hid}/rooms`, body).then((r) => r.data);
export const updateRoom = (rid, body) => API.put(`${ADM_BASE}/rooms/${rid}`, body).then((r) => r.data);
export const deleteRoom = (rid) => API.delete(`${ADM_BASE}/rooms/${rid}`).then((r) => r.data);
export const occupants = (hid) => API.get(`${ADM_BASE}/hostels/${hid}/occupants`).then((r) => r.data.occupants || []);

/** Preview of the auto pattern on the settings form (mirrors utils/admissions.js formatAdmissionNo). */
export const previewPattern = (s, year = new Date().getFullYear(), n = 1) => {
  const parts = [s.prefix || null, s.include_year ? String(year) : null].filter(Boolean);
  const base = parts.length ? parts.join(s.separator ?? "/") + (s.separator ?? "/") : "";
  return base + String(n).padStart(Number(s.digits) || 0, "0");
};
