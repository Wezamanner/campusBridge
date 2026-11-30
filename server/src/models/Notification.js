import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Recipient user reference is required'],
      index: true,
    },
    type: {
      type: String,
      enum: {
        values: ['deadline', 'grade', 'application', 'submission', 'message', 'system'],
        message: '{VALUE} is not a supported notification type',
      },
      required: [true, 'Notification type is required'],
    },
    title: {
      type: String,
      required: [true, 'Notification title is required'],
      trim: true,
      maxlength: 150,
    },
    message: {
      type: String,
      required: [true, 'Notification message body is required'],
      trim: true,
      maxlength: 500,
    },
    link: {
      type: String,
      trim: true,
      default: '',
    },
    read: {
      type: Boolean,
      default: false,
    },
    readAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

notificationSchema.index({ userId: 1, read: 1, createdAt: -1 });

// GAP-06: Compound index for deadline notification duplicate prevention in multi-instance deployments
// Prevents race conditions when multiple scheduler instances check for duplicates simultaneously
notificationSchema.index(
  { userId: 1, type: 1, title: 1, link: 1 },
  { 
    unique: true, 
    partialFilterExpression: { type: 'deadline' },
    name: 'deadline_notification_uniqueness'
  }
);

export const Notification = mongoose.model('Notification', notificationSchema);
export default Notification;
