import { z } from "zod";
export const kinds = [
  "person",
  "organization",
  "product",
  "platform",
  "resource",
  "problem",
  "opportunity",
  "risk",
  "community",
  "event",
  "signal",
  "source",
  "evidence",
  "conversation",
  "integration",
  "campaign",
  "channel",
  "move",
  "scenario",
  "decision",
  "experiment",
  "task",
  "milestone",
  "outcome",
] as const;
export const classes = [
  "verified_fact",
  "reported_claim",
  "inference",
  "hypothesis",
  "intention",
  "decision",
  "outcome",
];
export const recordSchema = z.object({
  id: z.string(),
  kind: z.enum(kinds),
  name: z.string().min(1).max(300),
  workspace: z.string(),
  classification: z.string(),
  notes: z.string(),
  status: z.string(),
  confidence: z.number().min(0).max(100),
  tags: z.array(z.string()),
  fields: z.record(z.string(), z.unknown()),
  sources: z.array(z.string()),
  revision: z.number(),
  created_at: z.string(),
  updated_at: z.string(),
});
export type RecordData = z.infer<typeof recordSchema>;
export type Edge = {
  id: string;
  source: string;
  target: string;
  relationship: string;
  direction: "directed" | "undirected";
  status: string;
  verified: boolean;
  confidence: number;
  evidence: string[];
  notes: string;
  revision: number;
};
export const stages = [
  "Identified",
  "Researched",
  "Contact established",
  "Technical engagement",
  "Integration evaluated",
  "Integration accepted",
  "Officially listed",
  "Recommended or bundled",
  "Repeatedly adopted",
  "Commercially active",
];
export function blank(kind: RecordData["kind"], workspace: string): RecordData {
  return {
    id: "",
    kind,
    name: "",
    workspace,
    classification: "hypothesis",
    notes: "",
    status: "active",
    confidence: 0,
    tags: [],
    fields: {},
    sources: [],
    revision: 0,
    created_at: "",
    updated_at: "",
  };
}
export function fieldText(v: unknown): string {
  return typeof v === "string" ? v : v === undefined ? "" : JSON.stringify(v);
}
export const fields: Partial<Record<RecordData["kind"], string[]>> = {
  person: [
    "role",
    "aliases",
    "url",
    "affiliations",
    "handles",
    "contact",
    "expertise",
    "interests",
    "collaboration",
    "relationship_stage",
    "follow_up",
    "last_interaction",
    "value_offered",
  ],
  organization: [
    "category", "aliases", "url", "repository", "audience", "affiliations",
    "commercial_model", "commercial_potential",
  ],
  product: [
    "organization_id",
    "category",
    "aliases",
    "audience",
    "url",
    "repository",
    "documentation",
    "version",
    "compatibility",
    "commercial_model",
    "adoption",
  ],
  platform: [
    "organization_id",
    "category",
    "aliases",
    "audience",
    "url",
    "repository",
    "commercial_model",
    "installation",
    "marketplace",
    "documentation",
  ],
  evidence: [
    "claim",
    "source_url",
    "source_document",
    "source_type",
    "publication_date",
    "observation_date",
    "retrieval_date",
    "excerpt",
    "verification_status",
    "contradictions",
    "review_date",
  ],
  integration: [
    "repository",
    "platform_id",
    "version",
    "compatibility",
    "installation",
    "supported_features",
    "tests",
    "limitations",
    "maintainer",
    "last_verification",
    "maintenance_review",
    "marketplace",
    "adoption",
    "commercial_potential",
  ],
  opportunity: [
    "person_id",
    "organization_id",
    "platform_id",
    "integration_id",
    "stage",
    "technical_readiness",
    "champion",
    "distribution_owner",
    "approvals",
    "current_placement",
    "desired_placement",
    "next_action",
    "follow_up",
    "blockers",
    "risk",
    "expected_value",
    "strategic_alignment",
    "strategic_scores",
    "commercial_scores",
    "weights",
    "override_reason",
  ],
  move: [
    "objective",
    "preconditions",
    "dependencies",
    "resources",
    "actions",
    "expected_outcomes",
    "probability",
    "cost",
    "time_requirements",
    "upside",
    "downside",
    "alternative_branches",
    "failure_conditions",
    "stop_conditions",
    "review_triggers",
    "actual_results",
  ],
  task: [
    "priority",
    "due_date",
    "owner",
    "dependencies",
    "next_action",
    "recurrence_days",
    "completed_at",
  ],
  scenario: [
    "objective",
    "preconditions",
    "alternative_branches",
    "failure_conditions",
    "actual_results",
  ],
  conversation: [
    "person_id",
    "organization_id",
    "product_id",
    "platform_id",
    "integration_id",
    "meaningful",
    "last_contact",
    "notes",
    "follow_up",
  ],
  campaign: ["objective", "targets", "actuals", "start_date", "end_date"],
  decision: ["objective", "alternatives", "reason", "actual_results"],
  signal: [
    "source_url",
    "cadence",
    "last_checked",
    "last_change",
    "next_action",
    "review_date",
  ],
  source: ["source_url", "source_document", "source_type", "review_date"],
};
export const arrayFields = [
  "dependencies",
  "links",
  "affiliations",
  "contradictions",
  "resources",
  "actions",
  "preconditions",
  "alternative_branches",
  "distribution_tiers",
  "strategic_alignment",
];
export const objectFields = [
  "strategic_scores",
  "commercial_scores",
  "weights",
  "targets",
  "actuals",
  "custom_fields",
];
export const numberFields = [
  "probability",
  "cost",
  "expected_value",
  "recurrence_days",
];
export function parseField(k: string, text: string): unknown {
  if (arrayFields.includes(k))
    return text
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
  if (objectFields.includes(k)) return JSON.parse(text || "{}");
  if (numberFields.includes(k)) return Number(text);
  if (k === "meaningful") return text === "true";
  return text;
}

export const savedViewsSchema = z.array(z.object({
  name:z.string().min(1), workspace:z.string(), start:z.string(), target:z.string(),
  depth:z.number().int().min(0).max(6), verified:z.boolean(), directed:z.boolean(),
  type:z.string(), confidence:z.number().min(0).max(100), relation:z.string(), date:z.string(), exclude:z.string(),
  layout_version:z.literal(2).optional(), path_target:z.string().optional(),
  view:z.object({x:z.number().finite(), y:z.number().finite(), scale:z.number().positive().max(3)}),
})).superRefine((views,ctx)=>{
  const seen=new Set<string>();
  views.forEach((view,index)=>{
    const key=JSON.stringify([view.workspace,view.name]);
    if(seen.has(key))ctx.addIssue({code:"custom",path:[index,"name"],message:"Duplicate saved view name in workspace"});
    seen.add(key);
  });
});
export type SavedView = z.infer<typeof savedViewsSchema>[number];

const historyRevisionSchema = z.object({ after: z.object({ revision: z.number().int().positive() }) });
export function historyLabel(event: unknown): string {
  const result = historyRevisionSchema.safeParse(event);
  return result.success ? `Revision ${result.data.after.revision}` : "History event";
}
