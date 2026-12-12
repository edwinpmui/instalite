// Route middleware: reject the request unless the session belongs to a logged-in user
export function requireLogin(req, res, next) {
  if (!req.session?.user_id) {
    return res.status(403).json({ error: "Not logged in." });
  }
  next();
}
