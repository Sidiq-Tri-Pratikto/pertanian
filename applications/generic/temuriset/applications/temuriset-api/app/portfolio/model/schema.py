"""Invention requests and responses."""

from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from app.core.types import CurrencyCode, Money
from app.needs.model.schema import Basis

Stage = Literal["IDEA", "PROTOTYPE", "PILOT", "WORKING", "MARKET"]
Timing = Literal["CURRENT", "PLANNED", "REQUESTED"]
Provenance = Literal["SOURCE_REPORTED", "SELF_DECLARED", "PROVIDED", "REVIEWED", "UNKNOWN"]
ClaimKind = Literal["creator", "contributor", "manager", "rights_holder", "authority"]
ClaimStatus = Literal["asserted", "not_established", "reviewed"]


def _text(max_length: int, min_length: int = 0) -> type[str]:
    return Annotated[str, StringConstraints(strip_whitespace=True, min_length=min_length, max_length=max_length)]  # type: ignore[return-value]


class FactInput(BaseModel):
    """A fact as the owner states it."""

    label: _text(120, 1)
    value: _text(200, 1)
    unit: _text(40) = ""
    timing: Timing
    provenance: Provenance = "SELF_DECLARED"
    key: _text(64) | None = None
    document_version_id: UUID | None = None


class ClaimInput(BaseModel):
    """A people-and-rights claim as the owner states it."""

    kind: ClaimKind
    subject_name: _text(160, 1)
    party_id: UUID | None = None
    scope: _text(200) = ""
    status: ClaimStatus = "asserted"
    source: _text(200) = ""
    asserted_at: datetime | None = None


class DocumentVersionChoice(BaseModel):
    """One version of the managing party's own document (055)."""

    model_config = ConfigDict(extra="forbid")

    document_id: UUID
    version: int = Field(ge=1)


class ReadinessInput(BaseModel):
    """Self-declared technology readiness level (TKT 1-9), optional note and optional private evidence (055)."""

    model_config = ConfigDict(extra="forbid")

    tkt_level: int = Field(ge=1, le=9)
    note: _text(500) = ""
    evidence: DocumentVersionChoice | None = None


class ReadinessResponse(BaseModel):
    """Stored TKT readiness. ``evidence`` is returned only to the managing party; never to other readers."""

    tkt_level: int
    note: str
    provenance: Literal["SELF_DECLARED"] = "SELF_DECLARED"
    has_evidence: bool
    evidence: DocumentVersionChoice | None = None


class CreateInventionRequest(BaseModel):
    """Start an invention for the acting party."""

    acting_party_id: UUID


class DraftRequest(BaseModel):
    """The whole draft. Optional fields never block a save; publication rules apply only on publish."""

    acting_party_id: UUID
    expected_version: int
    title: _text(200) = ""
    summary: _text(2000) = ""
    problem: _text(5000) = ""
    solution: _text(5000) = ""
    intended_users: _text(2000) = ""
    sector: _text(80) = ""
    stage: Stage | None = None
    keywords: Annotated[list[_text(40, 1)], Field(max_length=20)] = []
    facts: Annotated[list[FactInput], Field(max_length=50)] = []
    claims: Annotated[list[ClaimInput], Field(max_length=50)] = []
    private_notes: _text(5000) = ""
    readiness: ReadinessInput | None = None


class VersionedActionRequest(BaseModel):
    """Publish or archive against the version the client saw."""

    acting_party_id: UUID
    expected_version: int


class FactResponse(FactInput):
    """A stored fact."""


class ClaimResponse(ClaimInput):
    """A stored claim."""


class InventionVersionResponse(BaseModel):
    """One version as its owner sees it."""

    number: int
    state: str
    title: str
    summary: str
    problem: str
    solution: str
    intended_users: str
    sector: str
    stage: Stage | None
    keywords: list[str]
    facts: list[FactResponse]
    claims: list[ClaimResponse]
    private_notes: str
    published_at: datetime | None
    readiness: ReadinessResponse | None = None


class PublicPhotoResponse(BaseModel):
    """The photo the managing party published, with its size so the page can reserve the space."""

    document_id: UUID
    version: int
    alt: str
    width: int
    height: int
    orientation: int = Field(default=1, description="EXIF orientation 1 to 8, read before metadata was removed.")


class TeaserPhoto(BaseModel):
    """An owner-selected public image, with its safe retrieval URL and display metadata."""

    url: str
    alt: str
    width: int
    height: int
    orientation: int = 1

    @classmethod
    def from_selection(
        cls,
        invention_id: UUID,
        version_id: UUID | None,
        alt: str | None,
        width: int | None,
        height: int | None,
        orientation: int | None,
    ) -> "TeaserPhoto | None":
        """Project the selected version through the public, metadata-stripping photo endpoint."""
        if version_id is None or not width or not height:
            return None
        return cls(
            url=f"/api/v1/teasers/inventions/{invention_id}/photo?v={str(version_id)[:8]}",
            alt=alt or "",
            width=width,
            height=height,
            orientation=orientation or 1,
        )


class PublicProjectFunding(BaseModel):
    """One explicitly disclosed funding need for a named project outcome."""

    outcome: str
    min: Money
    max: Money
    currency: CurrencyCode
    basis: Basis
    period: str


class ProjectFundingChoice(PublicProjectFunding):
    """The version-specific budget identifier is only for the owner's publication control."""

    budget_id: UUID


class PublicPageResponse(BaseModel):
    """The owner's choices for the public invention page (051)."""

    enabled: bool = False
    field_test: str | None = None
    creator_name: str | None = None
    institution_name: str | None = None
    photo: PublicPhotoResponse | None = None
    show_pitching_activity: bool = False
    funding_budget_id: UUID | None = None
    show_funding_on_public_pages: bool = False
    funding_choices: list[ProjectFundingChoice] = Field(default_factory=list)
    content_locale: Literal["id", "en"] = "id"


class InventionResponse(BaseModel):
    """The owner's view: draft, published version and history."""

    id: UUID
    managing_party_id: UUID
    status: str
    version: int
    draft: InventionVersionResponse | None
    published: InventionVersionResponse | None
    history: list[int]
    investor_digest: bool = Field(
        default=False, description="Whether the managing party allows investor alerts and digests to include it."
    )
    public_page: PublicPageResponse = Field(default_factory=PublicPageResponse)
    operation_id: UUID | None = None


class InvestorDigestRequest(BaseModel):
    """Include or exclude the published invention from investor alerts and digests."""

    model_config = ConfigDict(extra="forbid")

    acting_party_id: UUID
    expected_version: int
    enabled: bool


class PublicPhotoChoice(BaseModel):
    """One version of the managing party's own document, as the public photo."""

    model_config = ConfigDict(extra="forbid")

    document_id: UUID
    version: int = Field(ge=1)


class PublicPageRequest(BaseModel):
    """Publish or withdraw the public invention page, independent of investor alerts (051)."""

    model_config = ConfigDict(extra="forbid")

    acting_party_id: UUID
    expected_version: int
    enabled: bool
    field_test: str | None = Field(default=None, max_length=600, description="A short public field-test summary.")
    show_pitching_activity: bool = Field(
        default=False, description="Allow the public card to show an aggregate count of active pitching schedules."
    )
    funding_budget_id: UUID | None = Field(
        default=None,
        description="Publish the amount from this budget version as the funding sought; null withdraws it.",
    )
    show_funding_on_public_pages: bool = Field(
        default=False, description="Also show this selected budget in the public catalogue and on the invention detail."
    )
    creator_name: _text(200) | None = Field(
        default=None, description="The person or team credited on public listings and detail."
    )
    institution_name: _text(160) | None = Field(default=None, description="Public institution credit for this work.")
    photo: PublicPhotoChoice | None = None
    photo_alt: str | None = Field(default=None, max_length=200, description="What the photo shows; required with one.")
    content_locale: Literal["id", "en"] = Field(default="id", description="The language the owner wrote in.")


class InventionSummaryResponse(BaseModel):
    """One row of Inovasi Saya."""

    id: UUID
    status: str
    title: str
    version: int
    has_draft: bool
    published_number: int | None


class PublishResponse(BaseModel):
    """The outcome of a publication."""

    version: int
    status: str
    operation_id: UUID | None = None


class PublicFactResponse(BaseModel):
    """A fact as anyone may read it."""

    label: str
    value: str
    unit: str
    timing: Timing
    provenance: Provenance


class PublicClaimResponse(BaseModel):
    """A claim as anyone may read it."""

    kind: ClaimKind
    subject_name: str
    scope: str
    status: ClaimStatus
    source: str
    asserted_at: datetime | None


class PublicMatchPublication(BaseModel):
    """Published invention fields used by the matching engine, without private fact keys or evidence links."""

    id: UUID
    managing_party_id: UUID
    number: int
    title: str
    summary: str
    problem: str
    solution: str
    stage: Stage | None
    sector: str
    keywords: list[str]
    tkt_level: int | None
    authority_statuses: list[str] | None


class PublicInventionResponse(BaseModel):
    """The published version and nothing private."""

    id: UUID
    managing_party_id: UUID
    managing_party_name: str
    number: int
    title: str
    summary: str
    problem: str
    solution: str
    intended_users: str
    sector: str
    stage: Stage | None
    keywords: list[str]
    facts: list[PublicFactResponse]
    claims: list[PublicClaimResponse]
    published_at: datetime | None
    readiness: ReadinessResponse | None = None
    portfolio_partnership_count: int | None = None
    saved_count: int = 0
    pitching_investor_count: int = 0
    supporting_investor_count: int = 0


class PublicCardListing(BaseModel):
    """Current published card, its public credit and the activity the owner chose to share."""

    id: UUID
    title: str
    summary: str
    sector: str
    content_locale: Literal["id", "en"]
    tkt_level: int | None = Field(default=None, ge=1, le=9, description="Self-declared TKT from the published version.")
    funding: PublicProjectFunding | None = None
    photo: TeaserPhoto | None = None
    creator_name: str | None = None
    institution_name: str | None = None
    pitching_investor_count: int = Field(
        default=0,
        ge=0,
        description=(
            "Distinct investors discussing or confirming a future pitching time when shared by the owner; 0 otherwise."
        ),
    )
    saved_count: int = Field(ge=0, description="Distinct verified active accounts currently saving the invention.")


class PublicPortfolioTotals(BaseModel):
    """Publicly confirmed support for an innovation and its managing portfolio."""

    supporting_investor_count: int = Field(
        ge=0, description="Distinct publicly confirmed investors supporting this innovation."
    )
    portfolio_partnership_count: int | None = Field(
        default=None,
        ge=1,
        description="Started, publicly disclosed agreements confirmed by both sides for this managing portfolio. "
        "Null when no eligible public record exists. The count does not identify the free-text credited creator.",
    )


class PublicInventionSearchItem(PublicCardListing, PublicPortfolioTotals):
    """One full-catalogue card, with only funding opted into catalogue and detail display."""


class PublicInventionSearchResponse(BaseModel):
    """A page of publicly discoverable innovations."""

    items: list[PublicInventionSearchItem]
    has_more: bool


class PublicInventionCard(PublicCardListing):
    """Published portfolio information for one public homepage card."""

    published_at: datetime | None
    tkt_level: int | None = Field(ge=1, le=9, description="Self-declared TKT from the published version.")
    is_trending: bool = Field(
        default=False,
        description="Legacy highlight label for five or more independent verified partners in 14 days. "
        "Unused and false for the monthly selection.",
    )


class PublicInventionCardResponse(PublicInventionCard, PublicPortfolioTotals):
    """A public homepage card with its managing portfolio's collaboration history."""

    portfolio_manager_name: str | None = Field(
        default=None, description="Managing party's display name, only with public history and an opted-in profile."
    )


UpdateStatus = Literal["DRAFT", "PUBLISHED", "WITHDRAWN"]


class UpdateRequest(BaseModel):
    """A new public update, saved as a draft (052)."""

    model_config = ConfigDict(extra="forbid")

    acting_party_id: UUID
    title: _text(120, 1)
    body: _text(1200, 1)
    content_locale: Literal["id", "en"] = Field(default="id", description="The language the owner wrote in.")


class EditUpdateRequest(UpdateRequest):
    """Correct an update's text against the version the client saw; a published one is never announced again."""

    expected_version: int


class InventionUpdateResponse(BaseModel):
    """A public update as its managing party sees it."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    invention_id: UUID
    title: str
    body: str
    content_locale: Literal["id", "en"]
    status: UpdateStatus
    published_at: datetime | None
    withdrawn_at: datetime | None
    version: int
    created_at: datetime
    updated_at: datetime
    operation_id: UUID | None = None
