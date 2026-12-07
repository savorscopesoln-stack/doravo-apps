import API from "../../api";

/* After creating: set the share on every new assessment. -> [{ subject, ok, message }] */
export async function applyShareToNew(created, weight) {
  return Promise.all(created.map(async ({ id, subject }) => {
    if (!id) return { subject, ok: false, message: "not created" };
    try {
      await API.put(`/lms-exam-share/${id}`, { lms_weight: Number(weight), course_ids: "auto" });
      return { subject, ok: true };
    } catch (err) {
      return { subject, ok: false, message: err?.response?.data?.message || "LMS share not set" };
    }
  }));
}
