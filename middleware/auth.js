import { verifyAccess } from '../utils/jwt.js';
import { User } from '../models/User.js';

export async function requireAuth(req, _res, next) {
  try {
    const auth = req.headers.authorization || '';
    const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;
    if (!token) return next({ status: 401, code: 'UNAUTHORIZED', message: 'Missing token' });

    const payload = verifyAccess(token);
    // fetch minimal user (fast)
    const user = await User.findById(payload.sub).select('_id role email status').lean();
    if (!user || user.status !== 'active') return next({ status: 401, code: 'UNAUTHORIZED', message: 'Invalid user' });

    req.user = user; // {_id, role, email, status}
    next();
  } catch (err) {
    next({ status: 401, code: 'UNAUTHORIZED', message: 'Invalid token' });
  }
}
