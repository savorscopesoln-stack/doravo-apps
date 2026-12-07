/* Reads the signed-in user from localStorage. A corrupt or non-object "user"
   value (half-written by an old build, edited by hand, an extension…) or a
   blocked storage (private mode, sandboxed iframe) returns null instead of
   throwing, so it can never take down every screen that calls getUser(). */
const read = (key) => {
  try { return localStorage.getItem(key); } catch { return null; }
};

export const getUser = () => {
  const raw = read("user");
  if (!raw) return null;
  try {
    const user = JSON.parse(raw);
    return user && typeof user === "object" && !Array.isArray(user) ? user : null;
  } catch {
    return null;
  }
};

export const getRole = () => {
  const user = getUser();
  return user?.role || null;
};

export const isLoggedIn = () => {
  return !!read("token");
};
