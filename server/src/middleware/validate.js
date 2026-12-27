const { BadRequestError } = require('../utils/errors');

function validateBody(schema) {
  return (req, _res, next) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      const details = parsed.error.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message,
      }));
      return next(new BadRequestError(details[0]?.message || 'Invalid request payload.', details));
    }
    req.body = parsed.data;
    return next();
  };
}

module.exports = {
  validateBody,
};
