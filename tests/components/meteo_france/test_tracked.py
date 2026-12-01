"""Tests for a Meteo-France entry following a person or device tracker."""

from datetime import timedelta
from unittest.mock import MagicMock, patch

from freezegun.api import FrozenDateTimeFactory
import probatio
import pytest
from pytest_homeassistant.common import MockConfigEntry, async_fire_time_changed

from homeassistant.components.meteo_france.const import (
    CONF_CITY,
    CONF_TRACKED_ENTITY,
    DOMAIN,
)
from homeassistant.config_entries import SOURCE_USER, ConfigEntryState
from homeassistant.core import HomeAssistant
from homeassistant.data_entry_flow import FlowResultType
from homeassistant.helpers import entity_registry as er

PERSON = "person.dou"
HOME = {"latitude": 49.764, "longitude": 2.270, "friendly_name": "Dou"}
# About 1 km and 50 km away from HOME.
NEAR = {**HOME, "latitude": 49.773}
FAR = {**HOME, "latitude": 50.214}


@pytest.fixture(name="tracked_entry")
def get_tracked_entry(hass: HomeAssistant) -> MockConfigEntry:
    """Entry following a person, as the config flow creates it."""
    hass.states.async_set(PERSON, "home", HOME)
    entry = MockConfigEntry(
        domain=DOMAIN,
        title="Position Dou",
        unique_id=f"tracked_{PERSON}",
        data={CONF_TRACKED_ENTITY: PERSON},
    )
    entry.add_to_hass(hass)
    return entry


async def test_flow_follows_a_person(hass: HomeAssistant) -> None:
    """Choosing a person creates an entry named after it, the city ignored."""
    hass.states.async_set(PERSON, "home", HOME)
    result = await hass.config_entries.flow.async_init(
        DOMAIN, context={"source": SOURCE_USER}
    )

    result = await hass.config_entries.flow.async_configure(
        result["flow_id"], {CONF_TRACKED_ENTITY: PERSON}
    )

    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert result["title"] == "Position Dou"
    assert result["data"] == {CONF_TRACKED_ENTITY: PERSON}
    assert result["result"].unique_id == f"tracked_{PERSON}"


async def test_city_field_is_not_required(hass: HomeAssistant) -> None:
    """The frontend refuses to send a required field empty, which hid the tracker."""
    result = await hass.config_entries.flow.async_init(
        DOMAIN, context={"source": SOURCE_USER}
    )

    city = next(key for key in result["data_schema"].schema if key == CONF_CITY)
    assert isinstance(city, probatio.Optional)


@pytest.mark.parametrize(
    "user_input",
    [
        pytest.param({}, id="nothing"),
        pytest.param({CONF_CITY: "  "}, id="blank_city"),
    ],
)
async def test_flow_asks_for_a_city_or_a_tracker(
    hass: HomeAssistant, user_input: dict[str, str]
) -> None:
    """Without a city or a tracker, the form comes back with an error."""
    result = await hass.config_entries.flow.async_init(
        DOMAIN, context={"source": SOURCE_USER}
    )

    result = await hass.config_entries.flow.async_configure(
        result["flow_id"], user_input
    )

    assert result["type"] is FlowResultType.FORM
    assert result["errors"] == {"base": "city_or_tracker"}


async def test_flow_refuses_an_entity_without_position(hass: HomeAssistant) -> None:
    """A tracker that does not report coordinates cannot be followed."""
    hass.states.async_set(PERSON, "unknown", {"friendly_name": "Dou"})
    result = await hass.config_entries.flow.async_init(
        DOMAIN, context={"source": SOURCE_USER}
    )

    result = await hass.config_entries.flow.async_configure(
        result["flow_id"], {CONF_CITY: "", CONF_TRACKED_ENTITY: PERSON}
    )

    assert result["type"] is FlowResultType.FORM
    assert result["errors"] == {CONF_TRACKED_ENTITY: "no_position"}


async def test_entities_named_after_the_entry(
    hass: HomeAssistant,
    tracked_entry: MockConfigEntry,
    entity_registry: er.EntityRegistry,
    patch_requests: MagicMock,
) -> None:
    """Entities keep the entry's name and ids, whatever town the person is in."""
    assert await hass.config_entries.async_setup(tracked_entry.entry_id)
    await hass.async_block_till_done()

    assert tracked_entry.state is ConfigEntryState.LOADED
    patch_requests.get_forecast.assert_called_with(HOME["latitude"], HOME["longitude"])
    weather = hass.states.get("weather.position_dou")
    assert weather.attributes["place"] == "La Clusaz"
    assert weather.attributes[CONF_TRACKED_ENTITY] == PERSON
    assert entity_registry.async_get("weather.position_dou").unique_id == (
        f"tracked_{PERSON}"
    )
    assert entity_registry.async_get(
        "sensor.position_dou_rain_probability"
    ).unique_id == (f"tracked_{PERSON}_rain_chance")
    assert hass.states.get("sensor.position_dou_weather_alert").state == "orange"


@pytest.mark.parametrize(
    ("position", "wait", "calls"),
    [
        pytest.param(NEAR, timedelta(minutes=20), 0, id="small_move"),
        pytest.param(FAR, timedelta(minutes=5), 0, id="too_soon"),
        pytest.param(FAR, timedelta(minutes=20), 1, id="real_move"),
    ],
)
async def test_refreshed_only_on_a_real_move(
    hass: HomeAssistant,
    tracked_entry: MockConfigEntry,
    patch_requests: MagicMock,
    freezer: FrozenDateTimeFactory,
    position: dict[str, float | str],
    wait: timedelta,
    calls: int,
) -> None:
    """Only a move of a few kilometres, a quarter of an hour apart, asks again."""
    assert await hass.config_entries.async_setup(tracked_entry.entry_id)
    await hass.async_block_till_done()
    at_setup = patch_requests.get_forecast.call_count

    freezer.tick(wait)
    hass.states.async_set(PERSON, "not_home", position)
    await hass.async_block_till_done()

    assert patch_requests.get_forecast.call_count - at_setup == calls


async def test_forecast_every_half_hour(
    hass: HomeAssistant,
    tracked_entry: MockConfigEntry,
    patch_requests: MagicMock,
    freezer: FrozenDateTimeFactory,
) -> None:
    """A followed entry asks Météo-France half as often as a city."""
    assert await hass.config_entries.async_setup(tracked_entry.entry_id)
    await hass.async_block_till_done()
    at_setup = patch_requests.get_forecast.call_count

    for _ in range(2):
        freezer.tick(timedelta(minutes=16))
        async_fire_time_changed(hass)
        await hass.async_block_till_done()

    assert patch_requests.get_forecast.call_count - at_setup == 1


async def test_unknown_position_is_not_ready(
    hass: HomeAssistant, tracked_entry: MockConfigEntry
) -> None:
    """Without a position, the entry waits for one instead of failing."""
    hass.states.async_set(PERSON, "unknown", {"friendly_name": "Dou"})
    with patch("homeassistant.components.meteo_france.MeteoFranceClient"):
        await hass.config_entries.async_setup(tracked_entry.entry_id)

    assert tracked_entry.state is ConfigEntryState.SETUP_RETRY
