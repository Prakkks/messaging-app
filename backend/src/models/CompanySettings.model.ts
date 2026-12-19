import { Schema, model, type Document, type Types } from 'mongoose';
import { toJSONPlugin } from './plugins/toJSON.js';

// ── Interface ──────────────────────────────────────────────────────────────

interface IBusinessHoursDay {
  open:  string;   // "09:00"
  close: string;   // "17:00"
  closed: boolean;
}

export interface IAnnouncement {
  id: string;
  title: string;
  date: string;
  content: string;
  tag?: string;
}

export interface IOffer {
  id: string;
  title: string;
  benefit: string;
  badge?: string;
}

export interface ICompanySettings extends Document {
  companyName:         string;
  supportDisplayName:  string;    // name shown to customers as sender
  description?:        string;    // Provider summary / tagline
  supportHours?:       string;    // Human-readable operating hours string
  hotline?:            string;    // Phone / Hotline
  email?:              string;    // Support Email
  website?:            string;    // Official Website URL
  facebook?:           string;    // Facebook Page / Profile URL
  instagram?:          string;    // Instagram Page / Profile URL
  insta?:              string;    // Instagram Alias
  tiktok?:             string;    // TikTok Page / Profile URL
  telegram?:           string;    // Telegram Channel / Handle URL
  whatsapp?:           string;    // WhatsApp Number / wa.me link
  address?:            string;    // Physical / Headquarters address
  office?:             string;    // Office / Headquarters alias
  showHotline?:        boolean;   // Dynamic public/login page toggle
  showEmail?:          boolean;   // Dynamic public/login page toggle
  showWebsite?:        boolean;   // Dynamic public/login page toggle
  showFacebook?:       boolean;   // Dynamic public/login page toggle
  showInstagram?:      boolean;   // Dynamic public/login page toggle
  showTiktok?:         boolean;   // Dynamic public/login page toggle
  showTelegram?:       boolean;   // Dynamic public/login page toggle
  showWhatsapp?:       boolean;   // Dynamic public/login page toggle
  announcements:       IAnnouncement[];
  offers:              IOffer[];
  logoKey?:            string;    // storage key
  businessHours: {
    timezone: string;
    monday:    IBusinessHoursDay;
    tuesday:   IBusinessHoursDay;
    wednesday: IBusinessHoursDay;
    thursday:  IBusinessHoursDay;
    friday:    IBusinessHoursDay;
    saturday:  IBusinessHoursDay;
    sunday:    IBusinessHoursDay;
  };
  autoReplyEnabled: boolean;
  autoReplyMessage?: string;
  maxAdmins:        number;
  updatedBy?:       Types.ObjectId;
  updatedAt:        Date;
}

// ── Sub-schema ─────────────────────────────────────────────────────────────

const daySchema = new Schema<IBusinessHoursDay>(
  {
    open:   { type: String, default: '09:00' },
    close:  { type: String, default: '17:00' },
    closed: { type: Boolean, default: false },
  },
  { _id: false },
);

const defaultDay = { open: '09:00', close: '17:00', closed: false };
const defaultClosed = { open: '09:00', close: '17:00', closed: true };

const announcementSchema = new Schema<IAnnouncement>(
  {
    id: { type: String, default: () => `ann-${Date.now()}-${Math.floor(Math.random() * 1000)}` },
    title: { type: String, default: '', trim: true },
    date: { type: String, default: '', trim: true },
    content: { type: String, default: '', trim: true },
    tag: { type: String, default: 'Notice', trim: true },
  },
  { _id: false },
);

const offerSchema = new Schema<IOffer>(
  {
    id: { type: String, default: () => `off-${Date.now()}-${Math.floor(Math.random() * 1000)}` },
    title: { type: String, default: '', trim: true },
    benefit: { type: String, default: '', trim: true },
    badge: { type: String, default: 'Special', trim: true },
  },
  { _id: false },
);

// ── Schema ─────────────────────────────────────────────────────────────────

const companySettingsSchema = new Schema<ICompanySettings>(
  {
    companyName: {
      type:      String,
      default:   'johnnyWithShark',
      trim:      true,
      maxlength: 100,
    },
    supportDisplayName: {
      type:      String,
      default:   'Customer Care',
      trim:      true,
      maxlength: 80,
    },
    description:  {
      type:    String,
      default: 'Instant load and cash out with all your favorite slots 🎰',
      trim:    true,
    },
    supportHours: { type: String, default: '', trim: true },
    hotline:      { type: String, default: '', trim: true },
    email:        { type: String, default: '', trim: true },
    website:      { type: String, default: '', trim: true },
    facebook:     { type: String, default: '', trim: true },
    instagram:    { type: String, default: '', trim: true },
    insta:        { type: String, default: '', trim: true },
    tiktok:       { type: String, default: '', trim: true },
    telegram:     { type: String, default: '', trim: true },
    whatsapp:     { type: String, default: '', trim: true },
    address:      { type: String, default: '', trim: true },
    office:       { type: String, default: '', trim: true },
    showHotline:   { type: Boolean, default: true },
    showEmail:     { type: Boolean, default: true },
    showWebsite:   { type: Boolean, default: true },
    showFacebook:  { type: Boolean, default: true },
    showInstagram: { type: Boolean, default: true },
    showTiktok:    { type: Boolean, default: true },
    showTelegram:  { type: Boolean, default: true },
    showWhatsapp:  { type: Boolean, default: true },
    announcements: { type: [announcementSchema], default: [] },
    offers:        { type: [offerSchema], default: [] },
    logoKey: { type: String },
    businessHours: {
      timezone:  { type: String, default: 'UTC' },
      monday:    { type: daySchema, default: defaultDay },
      tuesday:   { type: daySchema, default: defaultDay },
      wednesday: { type: daySchema, default: defaultDay },
      thursday:  { type: daySchema, default: defaultDay },
      friday:    { type: daySchema, default: defaultDay },
      saturday:  { type: daySchema, default: defaultClosed },
      sunday:    { type: daySchema, default: defaultClosed },
    },
    autoReplyEnabled: { type: Boolean, default: false },
    autoReplyMessage: { type: String, maxlength: 500 },
    maxAdmins:        { type: Number, default: 50, min: 1 },
    updatedBy: {
      type:     Schema.Types.ObjectId,
      ref:      'User',
      required: false,
    },
  },
  { timestamps: { createdAt: false, updatedAt: true } },
);

// ── Plugins ────────────────────────────────────────────────────────────────

companySettingsSchema.plugin(toJSONPlugin);
// No extra indexes — always a singleton document; looked up with findOne()

// ── Model ──────────────────────────────────────────────────────────────────

export const CompanySettings = model<ICompanySettings>('CompanySettings', companySettingsSchema);
