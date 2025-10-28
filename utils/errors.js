export class AppError extends Error {
constructor(status, code, message) {
super(message);
this.status = status;
this.code = code;
}
}
export class Unauthorized extends AppError { constructor(msg='Unauthorized'){ super(401,'UNAUTHORIZED',msg);} }
export class Forbidden extends AppError { constructor(msg='Forbidden'){ super(403,'FORBIDDEN',msg);} }
export class BadRequest extends AppError { constructor(msg='Bad Request'){ super(400,'BAD_REQUEST',msg);} }
export class NotFound extends AppError { constructor(msg='Not Found'){ super(404,'NOT_FOUND',msg);} }