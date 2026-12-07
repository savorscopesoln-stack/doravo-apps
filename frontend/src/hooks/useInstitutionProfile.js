import { useMemo } from "react";
import useSchoolSettings from "./useSchoolSettings";
import { getInstitutionProfile } from "../utils/institutionProfile";

/* The institution type Finance chose for this school (see utils/institutionProfile.js).
   Reads the same cached GET /api/school-settings every report screen already loads,
   so it costs no extra request. Until settings arrive it is the TTC profile,
   i.e. exactly the behaviour before institution types existed. */
export default function useInstitutionProfile() {
  const { settings } = useSchoolSettings();
  const type = settings?.institutionType;
  const opts = settings?.institutionOptions;
  const showPositions = opts && typeof opts === "object" ? opts.showPositions : undefined;
  // The school's Curriculum setup (PCIs, raters, boundaries, timetabling mode); keyed by value so the memo holds.
  const curriculumKey = JSON.stringify(settings?.curriculumOptions || null);
  return useMemo(
    () => getInstitutionProfile({ institutionType: type, institutionOptions: typeof showPositions === "boolean" ? { showPositions } : undefined, curriculumOptions: JSON.parse(curriculumKey) }),
    [type, showPositions, curriculumKey]
  );
}
