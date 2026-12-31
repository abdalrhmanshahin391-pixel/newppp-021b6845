export type Profile = any;
const q = new URLSearchParams(window.location.search);
const user = q.get("who") === "visitor" ? null : { id: "sample", email: "sara@example.com", created_at: "2026-10-04T09:00:00Z", user_metadata: {} };
const snap: any = {
  session: null, user, profile: user && { id: "sample", full_name: "Sara Haddad", username: "sara.h", email: "sara@example.com", phone: "0790000000" },
  isRealAdmin: q.get("who") === "admin", isTeacher: false, isCommittee: false, isCommitteeEn: false, isCommitteeAr: false, isCommitteeHead: false,
  isGolden: q.get("who") === "golden", isQa: false, loading: false,
};
export const subscribeAuth = () => () => {};
export const getAuthSnapshot = () => snap;
export const getAuthServerSnapshot = () => snap;
export const refreshAuthProfile = async () => {};
