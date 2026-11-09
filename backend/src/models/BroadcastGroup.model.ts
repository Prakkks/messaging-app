import { Schema, model, type Document, type Types } from 'mongoose';
import { toJSONPlugin } from './plugins/toJSON.js';

export interface IBroadcastGroup extends Document {
  name: string;
  description?: string;
  createdBy: Types.ObjectId;
  memberIds: Types.ObjectId[];
  isAllCustomers: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const broadcastGroupSchema = new Schema<IBroadcastGroup>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 300,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
    },
    memberIds: [
      {
        type: Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    isAllCustomers: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true },
);

broadcastGroupSchema.plugin(toJSONPlugin);
broadcastGroupSchema.index({ createdBy: 1, createdAt: -1 });

export const BroadcastGroup = model<IBroadcastGroup>('BroadcastGroup', broadcastGroupSchema);

