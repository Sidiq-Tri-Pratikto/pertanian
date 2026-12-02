"""Matching requests and responses."""

from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, Field

from app.intake.model.schema import TargetAvailabilityResponse
from app.matching.engine.retrieval import RetrievalMode

SourceType = Literal["SUPPORT_REQUEST", "FUNDING_REQUEST"]
Result = Literal["PASS", "FAIL", "UNKNOWN"]
DimensionId = Literal["sector", "topic", "readiness", "money", "form", "requirements", "evidence", "availability"]
DimensionStatus = Literal["MATCH", "PARTIAL", "MISMATCH", "UNKNOWN", "NOT_APPLICABLE"]
RecommendationKind = Literal[
    "requirement",
    "topic",
    "tkt_below",
    "tkt_missing",
    "stage",
    "money_missing",
    "money_gap",
    "form",
    "evidence",
    "sector",
    "availability",
    "no_need",
]


class MatchRequest(BaseModel):
    """Evaluate one owned source against every active opportunity."""

    acting_party_id: UUID
    source_type: SourceType
    source_id: UUID


class RequirementRow(BaseModel):
    """One requirement's result. ``action`` names what the applicant can do, such as ``complete-budget``."""

    requirement_id: UUID
    label: str
    field: str
    mandatory: bool
    applies_at: str
    verification_mode: str
    result: Result
    reason: str
    action: str | None


class FitResponse(BaseModel):
    """Conservative fit on 0–100 and the share of information it rests on; not a chance of funding."""

    lower: str
    upper: str
    coverage: str


class EvidenceResponse(BaseModel):
    """How much of the checklist rests on provided or reviewed evidence."""

    provided: int
    reviewed: int
    applicable: int
    note: str | None


class Dimension(BaseModel):
    """One aspect of a match result, scored 0–100 or None when unknown/not applicable (spec 057)."""

    id: DimensionId
    score: int | None
    status: DimensionStatus
    weight: str | None
    values: dict[str, Any]


class Estimate(BaseModel):
    """Engine-computed what-if estimate if the applicant's product genuinely meets the condition (spec 058)."""

    label: str
    fit: FitResponse
    gain: str


class Recommendation(BaseModel):
    """One honest, conditional improvement recommendation for an applicant (spec 058)."""

    kind: RecommendationKind
    blocking: bool
    dimension: DimensionId | None
    target: dict[str, Any]
    values: dict[str, Any]
    estimate: Estimate | None


class MatchResultResponse(BaseModel):
    """One opportunity version's result. Eligibility, readiness and fit are separate on purpose."""

    opportunity_id: UUID
    opportunity_version_id: UUID
    opportunity_version: int
    partner_party_id: UUID
    partner: str
    title: str
    availability: TargetAvailabilityResponse
    eligibility: Literal["ELIGIBLE", "NEEDS_VERIFICATION", "INCOMPATIBLE"]
    readiness: Literal["READY_TO_SUBMIT", "NEEDS_INFORMATION", "BLOCKED_FOR_THIS_TARGET"]
    relevant: bool
    label: str
    fit: FitResponse
    breakdown: list[Dimension] = []
    recommendations: list[Recommendation] = []
    reasons: list[str]
    gap: RequirementRow | None
    later: list[RequirementRow]
    rows: list[RequirementRow]
    evidence: EvidenceResponse


class HomepageMatchAspect(BaseModel):
    """The engine's score and status for a single aspect on an investor's card."""

    id: DimensionId
    score: int | None = Field(ge=0, le=100)
    status: DimensionStatus


class HomepageMatchResponse(BaseModel):
    """A signed-in investor's conservative fit for one homepage card, when supported."""

    invention_id: UUID
    match_percentage: int | None = Field(ge=0, le=100)
    mandate_title: str | None = None
    breakdown: list[HomepageMatchAspect] = Field(default_factory=list)


class MatchSource(BaseModel):
    """The source version a run evaluated."""

    type: SourceType
    id: UUID
    version: int
    title: str


class MatchModelPins(BaseModel):
    """Trusted identity and versions of a synthetic model profile."""

    model_id: str
    revision: str
    tokenizer: str
    truncation: str
    template: str
    calibration: str


class MatchRetrieval(BaseModel):
    """Safe provenance of a requested local experiment and its effective mode."""

    requested_mode: RetrievalMode
    effective_mode: RetrievalMode | Literal["lexical"]
    fallback_reason: Literal["artifact_missing", "artifact_invalid", "unsupported_input"] | None = None
    profile: str
    model: MatchModelPins
    fixture_version: str | None = None
    fixture_sha256: str | None = Field(default=None, exclude_if=lambda value: value is None)
    artifact_sha256: str | None = Field(default=None, exclude_if=lambda value: value is None)


class MatchRunResponse(BaseModel):
    """A stored run: recommended results first, then those not to be shown as a positive match."""

    run_id: UUID
    created_at: datetime
    engine: str
    policy_versions: dict[str, int]
    source: MatchSource
    results: list[MatchResultResponse]
    excluded: list[MatchResultResponse]
    operation_id: UUID | None = None
    retrieval: MatchRetrieval | None = Field(default=None, exclude_if=lambda value: value is None)


class FitInvention(BaseModel):
    """Summary of one of the acting party's published inventions in a fit matrix (spec 059)."""

    id: UUID
    title: str
    stage: str | None
    tkt_level: int | None


class FitOpportunity(BaseModel):
    """Summary of one active mandate in a fit matrix (spec 059)."""

    id: UUID
    title: str
    partner_party_id: UUID
    partner: str


class FitItem(BaseModel):
    """One own-product × active-mandate score, read-only and never stored (spec 059)."""

    invention: FitInvention
    source: MatchSource | None
    opportunity: FitOpportunity
    result: MatchResultResponse
    preview: bool


class PartnerBestFit(BaseModel):
    """Best fit summary for one partner in the investor finder list (spec 059)."""

    label: str
    eligibility: Literal["ELIGIBLE", "NEEDS_VERIFICATION", "INCOMPATIBLE"]
    fit: FitResponse
    invention_id: UUID
    invention_title: str
    opportunity_id: UUID
    preview: bool = False
    matching_products: int = 0
