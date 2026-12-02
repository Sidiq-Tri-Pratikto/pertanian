"""Count supporting parties per innovation, even when multiple confirmed deals link the same parties."""

from unittest.mock import AsyncMock
from uuid import uuid4

from pytest import MonkeyPatch
from sqlalchemy.ext.asyncio import AsyncSession

from app.relationships.model.schema import EffectiveResponse
from app.relationships.repository.sqlalchemy.models import PartnershipRecord
from app.relationships.service.service import RelationshipService


async def test_one_investor_with_two_deals_counts_once_per_innovation(monkeypatch: MonkeyPatch) -> None:
    first, second = uuid4(), uuid4()
    investor_a, investor_b = uuid4(), uuid4()
    deals = [
        PartnershipRecord(id=uuid4(), recipient_party_id=party, type="EQUITY")
        for party in (investor_a, investor_a, investor_b)
    ]
    linked = [(first, deals[0]), (first, deals[1]), (first, deals[2]), (second, deals[2])]
    visible = EffectiveResponse(version=1, fields=["type"], values={"type": "Ekuitas"})
    service = RelationshipService(AsyncMock(spec=AsyncSession))
    monkeypatch.setattr(service.repository, "funding_for_inventions", AsyncMock(return_value=linked))
    monkeypatch.setattr(service, "effective_many", AsyncMock(return_value={deal.id: visible for deal in deals}))

    assert await service.supporting_investor_counts([first, second]) == {first: 2, second: 1}
