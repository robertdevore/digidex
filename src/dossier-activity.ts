import { z } from "zod";
import type { RecordData } from "./contracts";

export const contactKinds = {
  email: "Email",
  social: "Social account",
  website: "Website",
  phone: "Phone",
  other: "Custom",
} as const;

export const contactStatuses = {
  unknown: "Unknown",
  not_contacted: "Not contacted",
  attempted: "Outreach attempted",
  communicated: "Communicated",
} as const;

export const communicationResults = {
  attempted: "Outreach attempted",
  no_reply: "No reply",
  communicated: "Communicated",
} as const;

export const interactionDirections = {
  outbound: "Outbound",
  inbound: "Inbound",
  two_way: "Two-way",
} as const;

export const relationshipStages = [
  "Unknown", "Observed", "Engaged publicly", "Direct contact", "Technical exchange",
  "Active relationship", "Collaborator", "Champion", "Partner", "Dormant",
];

const contacts = z.array(z.object({
  kind: z.enum(["email", "social", "website", "phone", "other"]),
  value: z.string(),
  label: z.string().optional(),
  notes: z.string().optional(),
}));
const interactions = z.array(z.object({
  date: z.string(),
  channel: z.string(),
  direction: z.enum(["outbound", "inbound", "two_way"]),
  summary: z.string(),
  subject: z.string().nullish(),
  status: z.enum(["attempted", "no_reply", "communicated"]).nullish(),
}));

export type ContactChannel = z.infer<typeof contacts>[number];
export type Interaction = z.infer<typeof interactions>[number];

export const blankCommunication: Interaction = {
  date: "", channel: "", direction: "outbound", summary: "",
};

export const relationshipFields = {
  collaboration: "Working relationship",
  next_action: "Next action",
  follow_up: "Follow-up date",
} as const;

export const legacyFields = {
  contact: "Contact notes",
  handles: "Recorded handles",
  last_interaction: "Recorded last interaction",
  last_contact: "Recorded last contact",
};

export const activityKeys = [
  "contact_channels", "contact_status", "interactions", "relationship_stage",
  ...Object.keys(relationshipFields), ...Object.keys(legacyFields),
];

export function supportsActivity(kind: RecordData["kind"]) {
  return ["person", "organization", "product", "platform", "integration", "community"].includes(kind);
}

export function readActivity(fields: RecordData["fields"]) {
  return {
    channels: contacts.safeParse(fields.contact_channels).data ?? [],
    interactions: interactions.safeParse(fields.interactions).data ?? [],
  };
}
