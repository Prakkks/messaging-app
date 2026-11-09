import { Schema, model, type Document, type Types } from 'mongoose';
import { toJSONPlugin } from './plugins/toJSON.js';

// ── Interface ──────────────────────────────────────────────────────────────

export interface IInternalNote extends Document {
  conversationId:    Types.ObjectId;
  authorId:          Types.ObjectId;
  content:           string;
  mentionedAdminIds: Types.ObjectId[];
  createdAt:         Date;
  updatedAt:         Date;
  // Retention: INDEFINITE — no TTL index
}

// ── Schema ─────────────────────────────────────────────────────────────────

const internalNoteSchema = new Schema<IInternalNote>(
  {
    conversationId: {
      type:      Schema.Types.ObjectId,
      ref:       'Conversation',
      required:  true,
      immutable: true,
    },
    authorId: {
      type:      Schema.Types.ObjectId,
      ref:       'User',
      required:  true,
      immutable: true,
    },
    content: {
      type:      String,
      required:  true,
      trim:      true,
      maxlength: 2000,
    },
    mentionedAdminIds: {
      type:    [Schema.Types.ObjectId],
      ref:     'User',
      default: [],
    },
  },
  { timestamps: true },
);

// ── Plugins & Indexes ──────────────────────────────────────────────────────

internalNoteSchema.plugin(toJSONPlugin);

// Primary query: load notes for a conversation (admin panel)
internalNoteSchema.index({ conversationId: 1, createdAt: -1 });

// ── Model ──────────────────────────────────────────────────────────────────

export const InternalNote = model<IInternalNote>('InternalNote', internalNoteSchema);
