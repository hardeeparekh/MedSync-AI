import React from "react";
import { Navigate } from "react-router-dom";
import { getToken } from "../services/session.js";

/**
 * Shows a page only to a signed-in user. Everyone else goes to the login page.
 *
 * This keeps signed-out visitors off pages that would be empty for them.
 * The data itself is protected on the server, which checks the login token
 * on every request.
 */
export default function ProtectedRoute({ children }) {
  if (!getToken()) {
    return <Navigate to="/login" replace />;
  }

  return children;
}
