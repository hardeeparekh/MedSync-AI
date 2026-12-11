/**
 * Use after authMiddleware.
 *
 * Some handlers read the user from the request body (`user`, `localuser` or
 * `userId`). A caller can put any id there, so this overwrites those fields
 * with the id from the verified login token. Other fields (name, email) are
 * kept because they are only used for display.
 */
export default function bindAuthenticatedUser(req, res, next) {
  if (!req.user || !req.user.id) {
    return res.status(401).json({ message: "Authentication required" });
  }

  const id = String(req.user.id);
  const body = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};

  for (const key of ["user", "localuser"]) {
    const value = body[key];
    const isPlainObject = value && typeof value === "object" && !Array.isArray(value);
    body[key] = isPlainObject ? { ...value, id, _id: id } : { id, _id: id };
  }
  if ("userId" in body) body.userId = id;

  req.body = body;
  next();
}
