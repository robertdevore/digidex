use crate::{Error, Result};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::BTreeMap;

pub const KINDS: &[&str] = &[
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
];
pub const CLASSES: &[&str] = &[
    "verified_fact",
    "reported_claim",
    "inference",
    "hypothesis",
    "intention",
    "decision",
    "outcome",
];
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Record {
    #[serde(default)]
    pub id: String,
    pub kind: String,
    pub name: String,
    #[serde(default = "workspace")]
    pub workspace: String,
    #[serde(default = "classification")]
    pub classification: String,
    #[serde(default)]
    pub notes: String,
    #[serde(default = "status")]
    pub status: String,
    #[serde(default)]
    pub confidence: u8,
    #[serde(default)]
    pub tags: Vec<String>,
    #[serde(default)]
    pub fields: BTreeMap<String, Value>,
    #[serde(default)]
    pub sources: Vec<String>,
    #[serde(default)]
    pub revision: i64,
    #[serde(default)]
    pub created_at: String,
    #[serde(default)]
    pub updated_at: String,
}
fn direction() -> String {
    "directed".into()
}
fn workspace() -> String {
    "default".into()
}
fn classification() -> String {
    "hypothesis".into()
}
fn status() -> String {
    "active".into()
}
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Edge {
    #[serde(default)]
    pub id: String,
    pub source: String,
    pub target: String,
    pub relationship: String,
    #[serde(default = "direction")]
    pub direction: String,
    #[serde(default = "status")]
    pub status: String,
    #[serde(default)]
    pub verified: bool,
    #[serde(default)]
    pub confidence: u8,
    #[serde(default)]
    pub evidence: Vec<String>,
    #[serde(default)]
    pub notes: String,
    #[serde(default)]
    pub first_observed: String,
    #[serde(default)]
    pub last_confirmed: String,
    #[serde(default)]
    pub review_date: String,
    #[serde(default)]
    pub revision: i64,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Mutation {
    #[serde(default)]
    pub record: Option<Record>,
    #[serde(default)]
    pub edge: Option<Edge>,
    #[serde(default)]
    pub expected_revision: Option<i64>,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Request {
    pub action: String,
    #[serde(default)]
    pub args: Value,
    #[serde(default)]
    pub dry_run: bool,
}
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum Role {
    Observer,
    Researcher,
    Editor,
    Administrator,
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Principal {
    pub role: Role,
    #[serde(default)]
    pub records: Vec<String>,
    #[serde(default)]
    pub fields: Vec<String>,
}
impl Principal {
    pub fn admin() -> Self {
        Self {
            role: Role::Administrator,
            records: vec![],
            fields: vec![],
        }
    }
}
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct ContactChannel {
    kind: String,
    value: String,
    #[serde(default)]
    label: String,
    #[serde(default)]
    notes: String,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Interaction {
    date: String,
    channel: String,
    direction: String,
    summary: String,
    subject: Option<String>,
    status: Option<String>,
}

fn validate_dossier_activity(key: &str, value: &Value) -> Result<()> {
    let invalid = |message: &str| Error::Invalid(format!("{key}: {message}"));
    let text = |v: &str, max| !v.trim().is_empty() && v.len() <= max;
    match key {
        "contact_status" => {
            if !matches!(
                value.as_str(),
                Some("unknown" | "not_contacted" | "attempted" | "communicated")
            ) {
                return Err(invalid("choose a supported communication status"));
            }
        }
        "contact_channels" => {
            let channels = Vec::<ContactChannel>::deserialize(value)
                .map_err(|_| invalid("expected an array of contact channels"))?;
            for (index, channel) in channels.iter().enumerate() {
                let valid_kind = matches!(
                    channel.kind.as_str(),
                    "email" | "social" | "website" | "phone" | "other"
                );
                let valid_value = match channel.kind.as_str() {
                    "email" => channel
                        .value
                        .split_once('@')
                        .is_some_and(|(local, domain)| {
                            !local.is_empty()
                                && !domain.is_empty()
                                && !domain.contains('@')
                                && !channel.value.chars().any(char::is_whitespace)
                        }),
                    "website" => {
                        channel
                            .value
                            .split_once("://")
                            .is_some_and(|(scheme, address)| {
                                matches!(scheme, "http" | "https")
                                    && !address
                                        .split(['/', '?', '#'])
                                        .next()
                                        .unwrap_or("")
                                        .is_empty()
                                    && !channel.value.chars().any(char::is_whitespace)
                            })
                    }
                    _ => true,
                };
                if !valid_kind
                    || !valid_value
                    || !text(&channel.value, 2048)
                    || channel.label.len() > 160
                    || channel.notes.len() > 4000
                {
                    return Err(invalid(&format!(
                        "channel {} needs a supported type, valid address or handle, and concise label and notes",
                        index + 1
                    )));
                }
            }
        }
        "interactions" => {
            let interactions = Vec::<Interaction>::deserialize(value)
                .map_err(|_| invalid("expected an array of interactions"))?;
            for (index, interaction) in interactions.iter().enumerate() {
                if interaction
                    .subject
                    .as_deref()
                    .is_some_and(|subject| !text(subject, 300))
                    || interaction.status.as_deref().is_some_and(|status| {
                        !matches!(status, "attempted" | "no_reply" | "communicated")
                    })
                {
                    return Err(invalid(&format!(
                        "communication {} has an invalid subject or result",
                        index + 1
                    )));
                }
                if interaction.date.len() != 10
                    || chrono::NaiveDate::parse_from_str(&interaction.date, "%Y-%m-%d")
                        .ok()
                        .is_none_or(|date| date.to_string() != interaction.date)
                    || !matches!(
                        interaction.direction.as_str(),
                        "outbound" | "inbound" | "two_way"
                    )
                    || !text(&interaction.channel, 160)
                    || !text(&interaction.summary, 4000)
                {
                    return Err(invalid(&format!(
                        "interaction {} needs a date (YYYY-MM-DD), channel, direction, and summary",
                        index + 1
                    )));
                }
            }
        }
        _ => unreachable!(),
    }
    Ok(())
}

pub fn validate_record(r: &Record) -> Result<()> {
    if !KINDS.contains(&r.kind.as_str()) || !CLASSES.contains(&r.classification.as_str()) {
        return Err(Error::Invalid("Unknown kind or classification".into()));
    }
    if r.name.trim().is_empty()
        || r.name.len() > 300
        || r.notes.len() > 1_000_000
        || r.workspace.is_empty()
        || r.workspace.len() > 100
        || r.confidence > 100
        || r.tags.len() > 100
    {
        return Err(Error::Invalid(
            "Invalid name, workspace, notes, tags or confidence".into(),
        ));
    }
    if r.classification == "verified_fact" && r.sources.is_empty() && r.kind != "evidence" {
        return Err(Error::Invalid(
            "Verified facts require evidence references".into(),
        ));
    }
    let common="url role aliases handles contact expertise interests collaboration distribution_tiers follow_up last_interaction review_date due_date priority owner dependencies links custom_fields objective preconditions resources actions expected_outcomes probability cost time_requirements upside downside alternative_branches failure_conditions stop_conditions review_triggers actual_results strategic_alignment strategic_scores commercial_scores weights override_reason repository host_platform version compatibility installation supported_features tests limitations maintainer upstream_changes last_verification maintenance_review marketplace documentation adoption support_issues commercial_potential organization affiliations audience category installation_friction technical_readiness primary_maintainer champion ecosystem_contact distribution_owner approvals current_placement desired_placement activation retention commercial_model next_action last_contact blockers risk expected_value stage relationship_stage source_url source_document source_type publication_date observation_date retrieval_date excerpt claim verification_status contradictions affected_users current_solutions severity alternatives willingness_to_pay experiments target_person reason recent_activity value_offered request draft approval sent_date response outcome cadence last_checked last_change recurrence completed_at target_person_id organization_id product_id platform_id integration_id person_id targets actuals start_date end_date meaningful recurrence_days";
    for (key, v) in &r.fields {
        if matches!(
            key.as_str(),
            "contact_channels" | "contact_status" | "interactions"
        ) {
            validate_dossier_activity(key, v)?;
            continue;
        }
        if !common.split_whitespace().any(|k| k == key) {
            return Err(Error::Invalid(format!("Unknown field: {key}")));
        }
        if key == "custom_fields" {
            if !v.is_object() {
                return Err(Error::Invalid("custom_fields must be an object".into()));
            }
            continue;
        }
        if [
            "dependencies",
            "sources",
            "links",
            "affiliations",
            "contradictions",
            "resources",
            "actions",
            "preconditions",
            "alternative_branches",
            "tags",
            "distribution_tiers",
            "strategic_alignment",
        ]
        .contains(&key.as_str())
        {
            if !v.is_array() || v.as_array().unwrap().iter().any(|x| !x.is_string()) {
                return Err(Error::Invalid(format!("{key} must be a string array")));
            }
        } else if [
            "strategic_scores",
            "commercial_scores",
            "weights",
            "targets",
            "actuals",
        ]
        .contains(&key.as_str())
        {
            if !v.is_object()
                || v.as_object().unwrap().values().any(|n| {
                    n.as_f64()
                        .map(|f| !f.is_finite() || f < 0.0 || f > 1e9)
                        .unwrap_or(true)
                })
            {
                return Err(Error::Invalid(format!(
                    "{key} requires nonnegative numeric components"
                )));
            }
        } else if [
            "confidence",
            "probability",
            "cost",
            "expected_value",
            "recurrence_days",
        ]
        .contains(&key.as_str())
        {
            if !v.is_number() {
                return Err(Error::Invalid(format!("{key} must be numeric")));
            }
        } else if key == "meaningful" {
            if !v.is_boolean() {
                return Err(Error::Invalid("meaningful must be boolean".into()));
            }
        } else if !v.is_string() {
            return Err(Error::Invalid(format!("{key} must be text")));
        }
        if ["url", "source_url", "repository"].contains(&key.as_str())
            && !v.as_str().unwrap_or("").is_empty()
            && !v.as_str().unwrap_or("").starts_with("https://")
            && !v.as_str().unwrap_or("").starts_with("http://")
        {
            return Err(Error::Invalid("Only HTTP(S) links allowed".into()));
        }
        if (key.ends_with("_date")
            || ["follow_up", "due_date", "review_date", "maintenance_review"]
                .contains(&key.as_str()))
            && !v.as_str().unwrap_or("").is_empty()
            && chrono::NaiveDate::parse_from_str(v.as_str().unwrap_or(""), "%Y-%m-%d").is_err()
        {
            return Err(Error::Invalid(format!("{key} requires YYYY-MM-DD")));
        }
    }
    if r.status.is_empty() || r.status.len() > 100 || r.tags.iter().any(|t| t.len() > 100) {
        return Err(Error::Invalid("Invalid status or tag length".into()));
    }
    if let Some(stage) = r.fields.get("stage").and_then(Value::as_str) {
        if ![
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
        ]
        .contains(&stage)
        {
            return Err(Error::Invalid("Unknown distribution stage".into()));
        }
    }
    if let Some(stage) = r.fields.get("relationship_stage").and_then(Value::as_str) {
        if ![
            "Unknown",
            "Observed",
            "Engaged publicly",
            "Direct contact",
            "Technical exchange",
            "Active relationship",
            "Collaborator",
            "Champion",
            "Partner",
            "Dormant",
        ]
        .contains(&stage)
        {
            return Err(Error::Invalid("Unknown relationship stage".into()));
        }
    }
    if let Some(days) = r.fields.get("recurrence_days") {
        if !days.as_u64().is_some_and(|d| (1..=3650).contains(&d)) {
            return Err(Error::Invalid(
                "Recurrence requires 1–3650 whole days".into(),
            ));
        }
    }
    if r.kind == "evidence"
        && (r
            .fields
            .get("claim")
            .and_then(Value::as_str)
            .unwrap_or("")
            .is_empty()
            || (r
                .fields
                .get("source_url")
                .and_then(Value::as_str)
                .unwrap_or("")
                .is_empty()
                && r.fields
                    .get("source_document")
                    .and_then(Value::as_str)
                    .unwrap_or("")
                    .is_empty()))
    {
        return Err(Error::Invalid(
            "Evidence requires claim and source URL or document".into(),
        ));
    }
    if let Some(p) = r.fields.get("probability").and_then(Value::as_f64) {
        if !(0.0..=1.0).contains(&p) {
            return Err(Error::Invalid("probability must be 0..1".into()));
        }
    }
    Ok(())
}
pub fn score(r: &Record, key: &str) -> Value {
    let components = r.fields.get(key).and_then(Value::as_object);
    let weights = r.fields.get("weights").and_then(Value::as_object);
    let mut total = 0.;
    let mut denominator = 0.;
    if let Some(c) = components {
        for (k, v) in c {
            let w = weights
                .and_then(|w| w.get(k))
                .and_then(Value::as_f64)
                .unwrap_or(1.);
            total += v.as_f64().unwrap_or(0.) * w;
            denominator += w;
        }
    }
    serde_json::json!({"value":if denominator>0.{Some(total/denominator)}else{None},"components":components,"weights":weights,"interpretation":"Subjective planning estimate, not an objective fact"})
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default, deny_unknown_fields)]
pub struct GraphFilter {
    pub directed: bool,
    pub min_confidence: u8,
    pub relationship: Option<String>,
    pub kind: Option<String>,
    pub since: Option<String>,
}

/// Shared by mutation and portable import; external data never bypasses domain rules.
pub fn validate_edge(edge: &Edge) -> Result<()> {
    if !["directed", "undirected"].contains(&edge.direction.as_str())
        || edge.relationship.trim().is_empty()
        || edge.relationship.len() > 100
        || edge.confidence > 100
        || edge.source == edge.target
    {
        return Err(Error::Invalid("Invalid relationship".into()));
    }
    if edge.verified && edge.evidence.is_empty() {
        return Err(Error::Invalid("Verified edges require evidence".into()));
    }
    Ok(())
}

pub(crate) fn validate_reference(owner: &Record, key: &str, target: &Record) -> Result<()> {
    if owner.id == target.id || owner.workspace != target.workspace {
        return Err(Error::Invalid(
            "Invalid cross-workspace or self reference".into(),
        ));
    }
    if key == "dependencies"
        && owner.kind == "task"
        && owner.status == "completed"
        && target.status != "completed"
    {
        return Err(Error::Invalid("Complete task dependencies first".into()));
    }
    let expected = match key {
        "person_id" | "target_person_id" => Some("person"),
        "organization_id" => Some("organization"),
        "product_id" => Some("product"),
        "platform_id" => Some("platform"),
        "integration_id" => Some("integration"),
        _ => None,
    };
    if expected.is_some_and(|kind| target.kind != kind) {
        return Err(Error::Invalid(format!("{key} has wrong entity type")));
    }
    Ok(())
}
