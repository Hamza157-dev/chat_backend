/**
 * Adapter: run Joi schema validation and return { error: string } or { error: null }
 * so services can keep using: if (result.error) throw new ServiceError(result.error, 400);
 */
export function validateWithJoi(schema, data, options = {}) {
    const { abortEarly = false } = options;
    const result = schema.validate(data, { abortEarly, stripUnknown: true });
    if (result.error) {
        const message = result.error.details.map((d) => d.message).join('; ');
        return { error: message };
    }
    return { error: null };
}
