"""Support for Meteo-France weather data."""

from datetime import timedelta
import logging

from meteofrance_api.client import MeteoFranceClient
from meteofrance_api.helpers import is_valid_warning_department
from requests import RequestException

from homeassistant.const import ATTR_LATITUDE, ATTR_LONGITUDE
from homeassistant.core import Event, EventStateChangedData, HomeAssistant, callback
from homeassistant.exceptions import ConfigEntryNotReady
from homeassistant.helpers.event import async_track_state_change_event
from homeassistant.util import dt as dt_util
from homeassistant.util.location import distance

from .const import CONF_TRACKED_ENTITY, METEO_FRANCE_DATA, PLATFORMS
from .coordinator import (
    MeteoFranceAlertUpdateCoordinator,
    MeteoFranceConfigEntry,
    MeteoFranceData,
    MeteoFranceForecastUpdateCoordinator,
    MeteoFranceRainUpdateCoordinator,
    MeteoFranceTrackedAlertUpdateCoordinator,
)

_LOGGER = logging.getLogger(__name__)

# A tracked entity reports its position often: only a real move asks Météo-France
# again, and not more than once every quarter of an hour.
TRACKED_MIN_MOVE = 5000
TRACKED_MIN_DELAY = timedelta(minutes=15)


async def async_setup_entry(hass: HomeAssistant, entry: MeteoFranceConfigEntry) -> None:
    """Set up a Meteo-France account from a config entry."""
    if (departments_with_alert := hass.data.get(METEO_FRANCE_DATA)) is None:
        departments_with_alert = hass.data[METEO_FRANCE_DATA] = set()

    client = MeteoFranceClient()

    coordinator_forecast = MeteoFranceForecastUpdateCoordinator(hass, entry, client)
    coordinator_rain = None
    coordinator_alert = None

    # Fetch initial data so we have data when entities subscribe
    await coordinator_forecast.async_refresh()

    if not coordinator_forecast.last_update_success:
        raise ConfigEntryNotReady

    if CONF_TRACKED_ENTITY in entry.data:
        await _async_setup_tracked(hass, entry, client, coordinator_forecast)
        return

    # Check rain forecast.
    coordinator_rain = MeteoFranceRainUpdateCoordinator(hass, entry, client)
    try:
        await coordinator_rain._async_refresh(log_failures=False)  # noqa: SLF001
    except RequestException:
        _LOGGER.warning(
            "1 hour rain forecast not available: %s is not in covered zone",
            entry.title,
        )

    department = coordinator_forecast.data.position.get("dept")
    _LOGGER.debug(
        "Department corresponding to %s is %s",
        entry.title,
        department,
    )
    if department is not None and is_valid_warning_department(department):
        if department not in departments_with_alert:
            coordinator_alert = MeteoFranceAlertUpdateCoordinator(
                hass,
                entry,
                client,
                department,
            )

            await coordinator_alert.async_refresh()

            if coordinator_alert.last_update_success:
                departments_with_alert.add(department)
        else:
            _LOGGER.warning(
                (
                    "Weather alert for department %s won't be added with city %s, as it"
                    " has already been added within another city"
                ),
                department,
                entry.title,
            )
    else:
        _LOGGER.warning(
            (
                "Weather alert not available: The city %s is not in metropolitan France"
                " or Andorre"
            ),
            entry.title,
        )

    entry.async_on_unload(entry.add_update_listener(_async_update_listener))

    if coordinator_rain and not coordinator_rain.last_update_success:
        coordinator_rain = None
    if coordinator_alert and not coordinator_alert.last_update_success:
        coordinator_alert = None
    entry.runtime_data = MeteoFranceData(
        forecast_coordinator=coordinator_forecast,
        rain_coordinator=coordinator_rain,
        alert_coordinator=coordinator_alert,
    )

    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)


async def async_unload_entry(
    hass: HomeAssistant, entry: MeteoFranceConfigEntry
) -> None:
    """Unload a config entry."""
    if entry.runtime_data.alert_coordinator and CONF_TRACKED_ENTITY not in entry.data:
        department = entry.runtime_data.forecast_coordinator.data.position.get("dept")
        hass.data[METEO_FRANCE_DATA].discard(department)
        _LOGGER.debug(
            (
                "Weather alert for depatment %s unloaded and released. It can be added"
                " now by another city"
            ),
            department,
        )

    await hass.config_entries.async_unload_platforms_or_raise(entry, PLATFORMS)
    if not hass.data[METEO_FRANCE_DATA]:
        hass.data.pop(METEO_FRANCE_DATA)


async def _async_update_listener(
    hass: HomeAssistant, entry: MeteoFranceConfigEntry
) -> None:
    """Handle options update."""
    await hass.config_entries.async_reload(entry.entry_id)


async def _async_setup_tracked(
    hass: HomeAssistant,
    entry: MeteoFranceConfigEntry,
    client: MeteoFranceClient,
    coordinator_forecast: MeteoFranceForecastUpdateCoordinator,
) -> None:
    """Set up an entry following a person or device tracker instead of a city."""
    # Rain and alerts depend on where the entity is: both are always created, and
    # unavailable outside the zones Météo-France covers.
    coordinator_rain = MeteoFranceRainUpdateCoordinator(hass, entry, client)
    await coordinator_rain.async_refresh()
    coordinator_alert = MeteoFranceTrackedAlertUpdateCoordinator(
        hass, entry, client, coordinator_forecast
    )
    await coordinator_alert.async_refresh()
    entry.runtime_data = MeteoFranceData(
        forecast_coordinator=coordinator_forecast,
        rain_coordinator=coordinator_rain,
        alert_coordinator=coordinator_alert,
    )
    last_refresh = dt_util.utcnow()

    async def _async_refresh_all() -> None:
        await coordinator_forecast.async_refresh()
        await coordinator_rain.async_refresh()
        await coordinator_alert.async_refresh()

    @callback
    def _async_moved(event: Event[EventStateChangedData]) -> None:
        nonlocal last_refresh
        if (new := event.data["new_state"]) is None or (
            coordinator_forecast.position is None
        ):
            return
        moved = distance(
            new.attributes.get(ATTR_LATITUDE),
            new.attributes.get(ATTR_LONGITUDE),
            *coordinator_forecast.position,
        )
        if (
            moved is None
            or moved < TRACKED_MIN_MOVE
            or dt_util.utcnow() - last_refresh < TRACKED_MIN_DELAY
        ):
            return
        last_refresh = dt_util.utcnow()
        entry.async_create_background_task(
            hass, _async_refresh_all(), f"meteo_france moved {entry.title}"
        )

    entry.async_on_unload(
        async_track_state_change_event(
            hass, entry.data[CONF_TRACKED_ENTITY], _async_moved
        )
    )
    entry.async_on_unload(entry.add_update_listener(_async_update_listener))
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
