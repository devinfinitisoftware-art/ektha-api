export const requireRole =
  (...allowed) =>
  (req, _res, next) => {
    if (!req.user || !allowed.includes(req.user.role)) {
      return next({
        status: 403,
        code: "FORBIDDEN",
        message: "Insufficient role",
      });
    }
    next();
  };
