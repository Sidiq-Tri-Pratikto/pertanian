"""Run the engine on authorized projections and keep each run reproducible (spec 019)."""

from collections.abc import Sequence
from dataclasses import asdict
from decimal import Decimal
from typing import Any
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.access.service.policy import check_context
from app.access.service.service import party_names
from app.capabilities.service.guard import CapabilityUnavailableError
from app.capabilities.service.service import select_capabilities
from app.core.errors.base import NotFoundError
from app.core.settings import get_settings
from app.documents.service.service import evidence_results
from app.funding.service.service import FundingService
from app.identity.model.models import Principal
from app.identity.service.accounts import account_is_demo
from app.identity.service.service import IdentityService
from app.intake.model.schema import OpportunityResponse
from app.intake.service.service import IntakeService
from app.matching.engine.evaluate import ENGINE, POLICY_VERSIONS, evaluate, rank, rank_experiment
from app.matching.engine.fit import MIN_COVERAGE, extract_terms, join_normalized_text
from app.matching.engine.inputs import Money, Source, Target
from app.matching.engine.recommend import recommend
from app.matching.model.schema import (
    HomepageMatchAspect,
    HomepageMatchResponse,
    MatchModelPins,
    MatchRequest,
    MatchResultResponse,
    MatchRetrieval,
    MatchRunResponse,
    MatchSource,
)
from app.matching.repository.sqlalchemy.models import MatchRunRecord
from app.matching.repository.sqlalchemy.repository import SqlAlchemyMatchingRepository
from app.matching.service.retrieval_adapter import PINS, PROFILE, RetrievalExperiment
from app.moderation.service.suspension import require_unsuspended
from app.needs.service.service import NeedsService
from app.portfolio.model.schema import InventionVersionResponse, PublicInventionResponse, PublicMatchPublication
from app.portfolio.service.service import PortfolioService, lock_moderation_target, version_view


def _decimal(text: str | None) -> Decimal | None:
    return None if text is None else Decimal(text)


def target_of(opportunity: OpportunityResponse, partner_name: str) -> Target:
    """Turn an opportunity as an applicant reads it into the engine's target.

    Args:
        opportunity (OpportunityResponse): The opportunity.
        partner_name (str): Its partner's name.

    Returns:
        Target: The engine input.
    """
    financial = opportunity.financial
    money = None
    if financial is not None:
        money = Money(
            low=_decimal(financial.min),
            high=_decimal(financial.max),
            currency=financial.currency,
            subject=financial.subject,
            basis=financial.basis,
            months=financial.months,
            scope=financial.scope,
        )
    return Target(
        opportunity_id=str(opportunity.id),
        version_id=str(opportunity.current_version_id),
        number=opportunity.number,
        partner_party_id=str(opportunity.partner_party_id),
        partner_name=partner_name,
        title=opportunity.title,
        active=opportunity.status == "ACTIVE",
        accepted_stages=tuple(opportunity.accepted_stages),
        sectors=tuple(opportunity.sectors),
        keywords=tuple(opportunity.keywords),
        relationship_forms=tuple(opportunity.relationship_forms),
        financial=money,
        requirements=tuple(
            {
                **row.model_dump(
                    include={
                        "label",
                        "field",
                        "operator",
                        "value",
                        "mandatory",
                        "applies_at",
                        "verification_mode",
                        "reason",
                    }
                ),
                "id": str(row.id),
            }
            for row in opportunity.requirements
        ),
        availability=opportunity.target_availability.model_dump(),
        min_tkt=opportunity.min_tkt,
    )


async def _evidence(
    session: AsyncSession, owner: UUID, versions: list[InventionVersionResponse]
) -> dict[str, tuple[dict[str, str], ...]]:
    """Evaluate each fact's linked file, by fact key; another party's file counts as absent."""
    linked = [(fact.key, fact.document_version_id) for version in versions for fact in version.facts]
    linked = [(key, version_id) for key, version_id in linked if key and version_id]
    results = await evidence_results(session, owner, [version_id for _, version_id in linked])
    documents: dict[str, list[dict[str, str]]] = {}
    for key, version_id in linked:
        documents.setdefault(key, []).append(
            results.get(version_id, {"DOCUMENT_PRESENT": "UNKNOWN", "REVIEWER_CONFIRMED": "UNKNOWN"})
        )
    return {key: tuple(files) for key, files in documents.items()}


def _tkt_of(versions: list[InventionVersionResponse | PublicInventionResponse]) -> int | None:
    levels = [
        readiness.tkt_level
        for version in versions
        if (readiness := getattr(version, "readiness", None)) is not None and readiness.tkt_level is not None
    ]
    return min(levels) if levels else None


def _content_fields(
    versions: Sequence[InventionVersionResponse | PublicInventionResponse | PublicMatchPublication],
) -> dict[str, Any]:
    first = versions[0] if versions else None
    keywords = tuple(word for version in versions for word in version.keywords)
    prose = tuple(
        text for version in versions for text in (version.title, version.summary, version.problem, version.solution)
    )
    return {
        "stage": first.stage if first else None,
        "sector": first.sector if first else "",
        "keywords": keywords,
        "text_terms": extract_terms(keywords, *prose),
        "text": join_normalized_text(keywords, *prose),
    }


def _invention_fields(versions: list[InventionVersionResponse | PublicInventionResponse]) -> dict[str, Any]:
    return {
        **_content_fields(versions),
        "tkt": _tkt_of(versions),
        "facts": tuple(
            (key, fact.timing) for version in versions for fact in version.facts if (key := getattr(fact, "key", None))
        ),
        "authority": tuple(
            claim.status for version in versions for claim in version.claims if claim.kind == "authority"
        ),
    }


def preview_source(
    version: InventionVersionResponse | PublicInventionResponse | PublicMatchPublication, invention_id: UUID
) -> Source:
    """Build a read-only preview source from a published invention version alone (budget, form, files omitted).

    Args:
        version (InventionVersionResponse | PublicInventionResponse): Published invention version or public view.
        invention_id (UUID): The invention id.

    Returns:
        Source: Engine input with money, relationship form and private files left unknown.
    """
    if isinstance(version, PublicMatchPublication):
        # PublicInventionResponse also omits private fact keys and evidence. Public authority claims remain scoreable.
        fields = {
            **_content_fields([version]),
            "facts": (),
            "tkt": version.tkt_level,
            "authority": tuple(version.authority_statuses or ()),
        }
    else:
        fields = _invention_fields([version])
    return Source(
        type="SUPPORT_REQUEST",
        id=str(invention_id),
        version=version.number,
        relationship=None,
        budget=None,
        contribution=None,
        accepts_partial=False,
        documents={},
        invention_id=str(invention_id),
        **fields,
    )


class MatchingService:
    """Evaluates an owned source against every other partner's active opportunities."""

    def __init__(self, session: AsyncSession) -> None:
        """Bind to the request.

        Args:
            session (AsyncSession): The request's session.
        """
        self.session = session
        self.repository = SqlAlchemyMatchingRepository(session)

    async def _guard_inventions(self, invention_ids: list[UUID], *, lock: bool) -> None:
        for invention_id in sorted(invention_ids):
            if lock:
                await lock_moderation_target(self.session, invention_id)
            await require_unsuspended(self.session, "INVENTION", invention_id)

    async def source_of(
        self, principal: Principal, source_type: str, source_id: UUID, *, lock_inventions: bool = False
    ) -> tuple[Source, str, list[UUID]]:
        """Build the engine's source from what the acting party owns.

        Args:
            principal (Principal): Who is signed in.
            source_type (str): ``SUPPORT_REQUEST`` or ``FUNDING_REQUEST``.
            source_id (UUID): The source.
            lock_inventions (bool, optional): Keep the source unsuspended until the pitch transaction finishes.

        Returns:
            tuple[Source, str, list[UUID]]: The engine input, a title to show, and the invention versions it reads.

        Raises:
            NotFoundError: When the acting party does not own it.
            CapabilityUnavailableError: For a raise when company funding is off.
        """
        owner = principal.active_party_id
        if source_type == "SUPPORT_REQUEST":
            request, version_id = await NeedsService(self.session).source(principal, source_id)
            await self._guard_inventions([request.invention_id], lock=lock_inventions)
            versions = [await version_view(self.session, version_id)]
            budget = request.budget
            money = None
            if budget is not None:
                money = Money(
                    low=_decimal(budget.min),
                    high=_decimal(budget.max),
                    currency=budget.currency,
                    basis=budget.basis,
                    months=request.months,
                    scope=budget.scope or request.scope,
                )
            source = Source(
                type=source_type,
                id=str(request.id),
                version=request.version,
                relationship=request.relationship_form,
                budget=money,
                accepts_partial=request.accepts_partial,
                documents=await _evidence(self.session, owner, versions),
                invention_id=str(request.invention_id),
                **_invention_fields(versions),
            )
            return source, request.invention_title, [version_id]
        settings = get_settings()
        if "company_funding" not in select_capabilities(settings.composition, settings.composition_overrides):
            raise CapabilityUnavailableError()
        raise_, version_ids = await FundingService(self.session).source(principal, source_id)
        await self._guard_inventions([link.invention_id for link in raise_.inventions], lock=lock_inventions)
        versions = [await version_view(self.session, version_id) for version_id in version_ids]
        first_invention_id = str(raise_.inventions[0].invention_id) if raise_.inventions else None
        source = Source(
            type=source_type,
            id=str(raise_.id),
            version=raise_.version,
            relationship="EQUITY" if raise_.financing_form == "equity" else None,
            entity="IDENTIFIED" if raise_.subject_type == "EXISTING_ENTITY" else "PROPOSED",
            contribution=Money(
                low=_decimal(raise_.desired_min), high=_decimal(raise_.desired_max), currency=raise_.currency
            ),
            accepts_partial=raise_.accepts_partial,
            documents=await _evidence(self.session, owner, versions),
            invention_id=first_invention_id,
            **_invention_fields(versions),
        )
        return source, raise_.subject_label, version_ids

    async def run(
        self, principal: Principal, request: MatchRequest, experiment: RetrievalExperiment | None = None
    ) -> MatchRunResponse:
        """Evaluate the source against each active opportunity separately, then order and persist the run.

        Args:
            principal (Principal): Who is signed in.
            request (MatchRequest): The source.
            experiment (RetrievalExperiment | None, optional): Startup experiment. Defaults to None.

        Returns:
            MatchRunResponse: The stored run.
        """
        check_context(principal, request.acting_party_id)
        source, title, _ = await self.source_of(principal, request.source_type, request.source_id)
        opportunities = await IntakeService(self.session).active_targets(principal.active_party_id)
        names = await party_names(self.session, list({item.partner_party_id for item in opportunities}))
        targets = [target_of(item, names.get(item.partner_party_id, "")) for item in opportunities]
        admitted = None
        if experiment and experiment.artifact and await account_is_demo(self.session, principal.account_id):
            admitted = experiment.select(source, title, targets)
        evidence = set(admitted or ())
        results = []
        for target in targets:
            evaluated = evaluate(source, target, retrieval_evidence=target.version_id in evidence)
            evaluated["recommendations"] = recommend(source, target, evaluated)
            results.append(evaluated)
        shown, excluded = rank(results) if admitted is None else rank_experiment(results, admitted)
        engine = ENGINE
        provenance = None
        if experiment is not None:
            provenance = MatchRetrieval(
                requested_mode=experiment.mode,
                effective_mode=experiment.mode if admitted is not None else "lexical",
                fallback_reason=(experiment.fallback or "unsupported_input") if admitted is None else None,
                profile=PROFILE,
                model=MatchModelPins(**PINS),
                fixture_version=experiment.corpus.version if experiment.corpus else None,
                fixture_sha256=experiment.corpus.digest if admitted is not None and experiment.corpus else None,
                artifact_sha256=experiment.artifact.digest if admitted is not None and experiment.artifact else None,
            )
            if admitted is not None:
                engine = f"{experiment.mode}-rules@1"
        inputs = asdict(source)
        if provenance is not None:
            inputs["retrieval"] = provenance.model_dump(mode="json")
        run = await self.repository.save_run(
            MatchRunRecord(
                actor_party_id=principal.active_party_id,
                source_type=source.type,
                source_id=request.source_id,
                source_version=source.version,
                source_title=title,
                engine=engine,
                policy_versions=POLICY_VERSIONS,
                inputs={
                    **{key: value for key, value in inputs.items() if key not in ("budget", "contribution")},
                    "budget": _money_json(source.budget),
                    "contribution": _money_json(source.contribution),
                    "targets": [result["opportunity_version_id"] for result in results],
                },
            ),
            [(True, result) for result in shown] + [(False, result) for result in excluded],
        )
        return MatchRunResponse(
            run_id=run.id,
            created_at=run.created_at,
            engine=run.engine,
            policy_versions=run.policy_versions,
            source=MatchSource(type=source.type, id=request.source_id, version=source.version, title=title),  # type: ignore[arg-type]
            results=[MatchResultResponse.model_validate(result) for result in shown],
            excluded=[MatchResultResponse.model_validate(result) for result in excluded],
            retrieval=provenance,
        )

    async def read(self, principal: Principal, run_id: UUID) -> MatchRunResponse:
        """Read a stored run of the acting party.

        Args:
            principal (Principal): Who is signed in.
            run_id (UUID): The run.

        Returns:
            MatchRunResponse: The run as it was computed.

        Raises:
            NotFoundError: When it is another party's run.
        """
        found = await self.repository.run(run_id)
        if found is None or found[0].actor_party_id != principal.active_party_id:
            raise NotFoundError()
        run, rows = found
        retrieval = run.inputs.get("retrieval")
        return MatchRunResponse(
            run_id=run.id,
            created_at=run.created_at,
            engine=run.engine,
            policy_versions=run.policy_versions,
            source=MatchSource(
                type=run.source_type,  # type: ignore[arg-type]
                id=run.source_id,
                version=run.source_version,
                title=run.source_title,
            ),
            results=[MatchResultResponse.model_validate(row.result) for row in rows if row.shown],
            excluded=[MatchResultResponse.model_validate(row.result) for row in rows if not row.shown],
            retrieval=MatchRetrieval.model_validate(retrieval) if retrieval is not None else None,
        )

    async def invention_fit(
        self, principal: Principal, invention_id: UUID, acting_party_id: UUID | None = None
    ) -> list[MatchResultResponse]:
        """Preview how one published invention fits each of the acting party's own active mandates (spec 057 P2).

        Reads only the invention's public projection; nothing is stored and private files are never read.

        Args:
            principal (Principal): Who is signed in.
            invention_id (UUID): The published invention.
            acting_party_id (UUID | None, optional): Optional acting party check. Defaults to None.

        Returns:
            list[MatchResultResponse]: One preview result per own active mandate, ordered by fit.
        """
        if acting_party_id is not None:
            check_context(principal, acting_party_id)
        public = await PortfolioService(self.session).public_view(invention_id)
        if public.managing_party_id == principal.active_party_id:
            return []
        return self._rank_preview(preview_source(public, invention_id), await self._mandate_targets(principal))

    async def _mandate_targets(self, principal: Principal) -> list[Target]:
        opportunities = await IntakeService(self.session).published_opportunities(principal.active_party_id)
        if not opportunities:
            return []
        names = await party_names(self.session, [principal.active_party_id])
        return [target_of(item, names.get(principal.active_party_id, "")) for item in opportunities]

    @staticmethod
    def _rank_preview(source: Source, targets: list[Target]) -> list[MatchResultResponse]:
        shown, excluded = rank([evaluate(source, target) for target in targets])
        return [MatchResultResponse.model_validate(item) for item in (*shown, *excluded)]

    async def homepage_matches(
        self, principal: Principal, acting_party_id: UUID | None = None, invention_ids: list[UUID] | None = None
    ) -> list[HomepageMatchResponse]:
        """Summarize the current investor's fit for homepage highlights or a specific page of public innovations.

        Args:
            principal (Principal): The signed-in account and its active party.
            acting_party_id (UUID | None): Expected context for this read.
            invention_ids (list[UUID] | None): Catalogue items in display order, or homepage highlights when omitted.

        Returns:
            list[HomepageMatchResponse]: One match per public card for a verified investor (including demo investors
                when demo mode is enabled), otherwise empty.
        """
        if acting_party_id is not None:
            check_context(principal, acting_party_id)
        settings = get_settings()
        account = (await IdentityService(self.session, settings).me(principal)).account
        if (
            account.persona != "mitra"
            or not account.email_verified
            or (account.kind == "demo" and not settings.demo_mode)
        ):
            return []

        portfolio = PortfolioService(self.session)
        if invention_ids is None:
            order = [card.id for card in await portfolio.recent_public_pages()]
            exclude_party = None
        else:
            order = list(dict.fromkeys(invention_ids))
            exclude_party = principal.active_party_id
        if not order:
            return []
        publications = await portfolio.public_match_publications(order, exclude_party=exclude_party)
        if not publications:
            return []
        by_id = {item.id: item for item in publications}
        targets = await self._mandate_targets(principal)
        result = []
        for invention_id in order:
            if (publication := by_id.get(invention_id)) is None:
                continue
            # Preserve the empty score on the investor's own homepage highlight. Catalogue batches omit it.
            matches = (
                []
                if publication.managing_party_id == principal.active_party_id
                else self._rank_preview(preview_source(publication, invention_id), targets)
            )
            # Keep every aspect from the same available, eligible mandate as the detail page's conservative score.
            best = next(
                (
                    match
                    for match in matches
                    if match.eligibility == "ELIGIBLE"
                    and match.relevant
                    and match.availability.available
                    and Decimal(match.fit.coverage) >= MIN_COVERAGE
                ),
                None,
            )
            result.append(
                HomepageMatchResponse(
                    invention_id=invention_id,
                    match_percentage=int(Decimal(best.fit.lower)) if best else None,
                    mandate_title=best.title if best else None,
                    breakdown=[
                        HomepageMatchAspect(id=aspect.id, status=aspect.status, score=aspect.score)
                        for aspect in best.breakdown
                    ]
                    if best
                    else [],
                )
            )
        return result


def _money_json(money: Money | None) -> dict[str, Any] | None:
    if money is None:
        return None
    return {
        **asdict(money),
        "low": None if money.low is None else str(money.low),
        "high": None if money.high is None else str(money.high),
    }
