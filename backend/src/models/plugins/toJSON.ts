import type { Schema } from 'mongoose';

/**
 * toJSON plugin — applied to every model.
 *
 * Transforms:
 *  - Renames `_id` → `id` (string)
 *  - Removes `__v` (Mongoose version key)
 *  - Removes sensitive fields (e.g. passwordHash)
 */
export function toJSONPlugin(schema: Schema): void {
  schema.set('toJSON', {
    virtuals: true,
    transform(_doc, ret: Record<string, unknown>) {
      ret['id'] = (ret['_id'] as { toString(): string } | undefined)?.toString();
      delete ret['_id'];
      delete ret['__v'];
      delete ret['passwordHash'];
      return ret;
    },
  });
}
