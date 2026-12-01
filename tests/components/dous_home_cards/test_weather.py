"""Tests for the Météo-France forecast at a position."""

from collections.abc import Generator
from unittest.mock import MagicMock, patch

from freezegun.api import FrozenDateTimeFactory
from meteofrance_api.model import CurrentPhenomenons, Forecast, Rain
import pytest
from pytest_homeassistant.common import load_json_object_fixture
from pytest_homeassistant.typing import WebSocketGenerator
from requests import ConnectionError as RequestsConnectionError

from homeassistant.components.dous_home_cards.const import DOMAIN
from homeassistant.core import HomeAssistant
from homeassistant.setup import async_setup_component

# Answers recorded for the Météo-France integration, at La Clusaz.
FIXTURES = "meteo_france"
POSITION = {"latitude": 45.904, "longitude": 6.423}


@pytest.fixture(name="client")
def mock_client() -> Generator[MagicMock]:
    """Météo-France answering with the recorded data."""
    with patch(
        "homeassistant.components.dous_home_cards.weather.MeteoFranceClient"
    ) as mock:
        client = mock.return_value
        client.get_forecast.return_value = Forecast(
            load_json_object_fixture("raw_forecast.json", FIXTURES)
        )
        client.get_rain.return_value = Rain(
            load_json_object_fixture("raw_rain.json", FIXTURES)
        )
        client.get_warning_current_phenomenons.return_value = CurrentPhenomenons(
            load_json_object_fixture("raw_warning_current_phenomenons.json", FIXTURES)
        )
        yield client


@pytest.fixture(autouse=True)
async def setup_integration(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    """Set up the integration at the time of the recorded forecast."""
    freezer.move_to("2025-01-27 15:10:00+00:00")
    assert await async_setup_component(hass, DOMAIN, {DOMAIN: {}})


@pytest.mark.usefixtures("client")
async def test_forecast_shaped_like_the_entity(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator
) -> None:
    """Conditions, units and sensors come out as the weather entity gives them."""
    ws = await hass_ws_client(hass)

    await ws.send_json_auto_id({"type": f"{DOMAIN}/weather", **POSITION})
    msg = await ws.receive_json()

    assert msg["success"]
    data = msg["result"]
    assert data["place"] == "La Clusaz"
    assert data["department"] == "74"
    assert data["current"]["condition"] == "partlycloudy"
    assert data["current"]["temperature"] == 9.1
    assert data["current"]["apparent_temperature"] == 5.4
    assert data["current"]["wind_speed"] == 28.8
    assert data["current"]["wind_gust_speed"] == 64.8
    assert data["current"]["wind_bearing"] == 200
    assert data["hourly"][0]["datetime"] == "2025-01-27T15:00:00+00:00"
    assert data["daily"][0] == {
        "datetime": "2025-01-27T00:00:00+00:00",
        "condition": "partlycloudy",
        "temperature": 10.4,
        "templow": 6.9,
        "humidity": 90,
        "precipitation": 1.3,
    }
    assert data["sensors"]["freeze_chance"] == 0
    assert data["sensors"]["cloud_cover"] == 70
    assert data["next_rain"]["1_hour_forecast"]["0 min"] == "Temps sec"
    assert data["alert"]["state"] == "Orange"
    assert data["alert"]["risks"]


async def test_forecast_kept_an_hour(
    hass: HomeAssistant,
    hass_ws_client: WebSocketGenerator,
    client: MagicMock,
    freezer: FrozenDateTimeFactory,
) -> None:
    """A phone asking again nearby is answered from cache until it is stale."""
    ws = await hass_ws_client(hass)

    for latitude in (45.904, 45.9041):
        await ws.send_json_auto_id(
            {"type": f"{DOMAIN}/weather", "latitude": latitude, "longitude": 6.423}
        )
        assert (await ws.receive_json())["success"]
    assert client.get_forecast.call_count == 1

    freezer.tick(3601)
    await ws.send_json_auto_id({"type": f"{DOMAIN}/weather", **POSITION})
    assert (await ws.receive_json())["success"]
    assert client.get_forecast.call_count == 2


async def test_forced_forecast_skips_the_cache(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator, client: MagicMock
) -> None:
    """The card's button asks Météo-France again, however recent the cache."""
    ws = await hass_ws_client(hass)

    for force in (False, True):
        await ws.send_json_auto_id(
            {"type": f"{DOMAIN}/weather", **POSITION, "force": force}
        )
        assert (await ws.receive_json())["success"]

    assert client.get_forecast.call_count == 2


async def test_forecast_unavailable(
    hass: HomeAssistant, hass_ws_client: WebSocketGenerator, client: MagicMock
) -> None:
    """When Météo-France does not answer, the card is told so."""
    client.get_forecast.side_effect = RequestsConnectionError("down")
    ws = await hass_ws_client(hass)

    await ws.send_json_auto_id({"type": f"{DOMAIN}/weather", **POSITION})
    msg = await ws.receive_json()

    assert not msg["success"]
    assert msg["error"]["code"] == "unavailable"
