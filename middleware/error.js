import { ZodError } from 'zod';


export function errorHandler(err, _req, res, _next) {
// Handle JSON parse errors from body-parser
if (err && (err.type === 'entity.parse.failed' || err.statusCode === 400) && err.message?.toLowerCase().includes('json')) {
  return res.status(400).json({ error: 'INVALID_JSON', message: 'Malformed JSON body' });
}
if (err instanceof ZodError) {
return res.status(400).json({ error: 'VALIDATION_ERROR', details: err.flatten() });
}
if (err?.status && err?.code) {
return res.status(err.status).json({ error: err.code, message: err.message });
}
console.error(err);
return res.status(500).json({ error: 'INTERNAL', message: 'Something went wrong' });
}
