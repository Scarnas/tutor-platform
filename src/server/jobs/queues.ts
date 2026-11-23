export const queues = {
  emailSend: "email.send",
  emailSweep: "email.sweep",
  lessonReminders: "lessons.reminders",
  holdExpiry: "lessons.expire-holds",
  cleanup: "maintenance.cleanup",
} as const;

export type EmailSendJob = { emailEventId: string };
