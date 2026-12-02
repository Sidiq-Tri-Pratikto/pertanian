"""Matching: run an owned source against active opportunities, and read a stored run."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Query, Request, Response, status

from app.core.database import SessionDep
from app.core.security import PrincipalDep
from app.matching.model.schema import (
    FitItem,
    HomepageMatchResponse,
    MatchRequest,
    MatchResultResponse,
    MatchRunResponse,
)
from app.matching.service.fit import FitService
from app.matching.service.service import MatchingService
from app.platform.model.schema import OperationResult
from app.platform.service.idempotency import Idempotency, idempotent

router = APIRouter(tags=["matching"])


@router.post("/matches", status_code=status.HTTP_201_CREATED, summary="Match a need or raise")
async def run_match(
    body: MatchRequest,
    principal: PrincipalDep,
    session: SessionDep,
    request: Request,
    operation: Idempotency = idempotent("matches.run"),
) -> MatchRunResponse:
    """Evaluate an owned source against every other partner's active opportunity, with reasons and gaps.

    Args:
        body (MatchRequest): The source.
        principal (PrincipalDep): Who is signed in.
        session (SessionDep): Database session.
        request (Request): Carries the immutable startup retrieval snapshot.
        operation (Idempotency): Replays a retried request.

    Returns:
        MatchRunResponse: The stored run.
    """
    experiment = getattr(request.app.state, "match_retrieval", None)
    run = await MatchingService(session).run(principal, body, experiment)
    run.operation_id = operation.operation_id
    return await operation.respond(  # type: ignore[return-value]
        run, status_code=201, result=OperationResult(type="match_run", id=str(run.run_id))
    )


@router.get("/match-runs/{run_id}", summary="Read a match run")
async def read_match_run(run_id: UUID, principal: PrincipalDep, session: SessionDep) -> MatchRunResponse:
    """Read a stored run as it was computed.

    Args:
        run_id (UUID): The run.
        principal (PrincipalDep): Who is signed in.
        session (SessionDep): Database session.

    Returns:
        MatchRunResponse: The run.
    """
    return await MatchingService(session).read(principal, run_id)


@router.get("/inventions/{invention_id}/fit", summary="Preview how a published invention fits my active mandates")
async def preview_invention_fit(
    invention_id: UUID,
    principal: PrincipalDep,
    session: SessionDep,
    acting_party_id: UUID | None = None,
) -> list[MatchResultResponse]:
    """Evaluate a published invention's public projection against each of the acting party's own active mandates.

    Args:
        invention_id (UUID): The published invention.
        principal (PrincipalDep): Who is signed in.
        session (SessionDep): Database session.
        acting_party_id (UUID | None, optional): Optional acting party check. Defaults to None.

    Returns:
        list[MatchResultResponse]: One preview result per active mandate; nothing is stored.
    """
    return await MatchingService(session).invention_fit(principal, invention_id, acting_party_id)


@router.get("/homepage/matches", summary="Read my overall and per-aspect fit for public innovation cards")
async def homepage_matches(
    response: Response,
    principal: PrincipalDep,
    session: SessionDep,
    acting_party_id: UUID | None = None,
    invention_id: Annotated[list[UUID] | None, Query(max_length=12)] = None,
) -> list[HomepageMatchResponse]:
    """Return the signed-in verified investor's own best eligible match and its aspect scores.

    Args:
        response (Response): The outgoing response, never shared or cached.
        principal (PrincipalDep): Who is signed in and which party they act as.
        session (SessionDep): Database session.
        acting_party_id (UUID | None): Expected context for the private read.
        invention_id (list[UUID] | None): IDs on one public catalogue page. Omit for homepage highlights.

    Returns:
        list[HomepageMatchResponse]: The overall percentage and aspect scores from one eligible mandate, if known.
    """
    response.headers["Cache-Control"] = "private, no-store"
    return await MatchingService(session).homepage_matches(principal, acting_party_id, invention_id)


@router.get("/fit", summary="Score my published products against active mandates")
async def list_fit(
    principal: PrincipalDep,
    session: SessionDep,
    acting_party_id: UUID | None = None,
    partner_party_id: UUID | None = None,
    invention_id: UUID | None = None,
) -> list[FitItem]:
    """Read-only product × mandate fit matrix for the acting party's published products (spec 059).

    Args:
        principal (PrincipalDep): Who is signed in.
        session (SessionDep): Database session.
        acting_party_id (UUID | None, optional): Optional acting party check. Defaults to None.
        partner_party_id (UUID | None, optional): Filter to one partner. Defaults to None.
        invention_id (UUID | None, optional): Filter to one own product. Defaults to None.

    Returns:
        list[FitItem]: Ordered fit items with breakdown and recommendations; never stored.
    """
    return await FitService(session).list(
        principal,
        acting_party_id=acting_party_id,
        partner_party_id=partner_party_id,
        invention_id=invention_id,
    )
