"""Support for Meteo-France weather data."""

from dataclasses import dataclass
from datetime import timedelta
import logging
from typing import override

from meteofrance_api.client import MeteoFranceClient
from meteofrance_api.helpers import is_valid_warning_department
from meteofrance_api.model import CurrentPhenomenons, Forecast, Rain
from requests import RequestException

from homeassistant.config_entries import ConfigEntry
from homeassistant.const import (
    ATTR_LATITUDE,
    ATTR_LONGITUDE,
    CONF_LATITUDE,
    CONF_LONGITUDE,
)
from homeassistant.core import HomeAssistant
from homeassistant.helpers.update_coordinator import DataUpdateCoordinator, UpdateFailed

from .const import CONF_TRACKED_ENTITY, DOMAIN

_LOGGER = logging.getLogger(__name__)

type MeteoFranceConfigEntry = ConfigEntry[MeteoFranceData]


@dataclass
class MeteoFranceData:
    """Data for the Meteo-France integration."""

    forecast_coordinator: MeteoFranceForecastUpdateCoordinator
    rain_coordinator: MeteoFranceRainUpdateCoordinator | None
    alert_coordinator: MeteoFranceAlertUpdateCoordinator | None


SCAN_INTERVAL_RAIN = timedelta(minutes=5)
SCAN_INTERVAL = timedelta(minutes=15)
# A followed position changes the forecast less than it costs calls: half as often,
# a move asking for a refresh in between (see __init__).
SCAN_INTERVAL_TRACKED = timedelta(minutes=30)


def entry_position(hass: HomeAssistant, entry: ConfigEntry) -> tuple[float, float]:
    """Coordinates of the entry: its city, or where its tracked entity is now."""
    if (tracked := entry.data.get(CONF_TRACKED_ENTITY)) is None:
        return entry.data[CONF_LATITUDE], entry.data[CONF_LONGITUDE]
    state = hass.states.get(tracked)
    if (
        state is None
        or state.attributes.get(ATTR_LATITUDE) is None
        or state.attributes.get(ATTR_LONGITUDE) is None
    ):
        raise UpdateFailed(f"{tracked} has no position")
    return state.attributes[ATTR_LATITUDE], state.attributes[ATTR_LONGITUDE]


class MeteoFranceForecastUpdateCoordinator(DataUpdateCoordinator[Forecast]):
    """Coordinator for Meteo-France forecast data."""

    config_entry: MeteoFranceConfigEntry

    def __init__(
        self,
        hass: HomeAssistant,
        entry: MeteoFranceConfigEntry,
        client: MeteoFranceClient,
    ) -> None:
        """Initialize the coordinator."""
        super().__init__(
            hass,
            _LOGGER,
            name=f"Météo-France forecast for city {entry.title}",
            config_entry=entry,
            update_interval=SCAN_INTERVAL_TRACKED
            if CONF_TRACKED_ENTITY in entry.data
            else SCAN_INTERVAL,
        )
        self._client = client
        self.position: tuple[float, float] | None = None

    @override
    async def _async_update_data(self) -> Forecast:
        """Get data from Meteo-France forecast."""
        position = entry_position(self.hass, self.config_entry)
        try:
            forecast = await self.hass.async_add_executor_job(
                self._client.get_forecast, *position
            )
        except RequestException as err:
            raise UpdateFailed(
                translation_domain=DOMAIN, translation_key="update_failed"
            ) from err
        self.position = position
        return forecast


class MeteoFranceRainUpdateCoordinator(DataUpdateCoordinator[Rain]):
    """Coordinator for Meteo-France rain data."""

    config_entry: MeteoFranceConfigEntry

    def __init__(
        self,
        hass: HomeAssistant,
        entry: MeteoFranceConfigEntry,
        client: MeteoFranceClient,
    ) -> None:
        """Initialize the coordinator."""
        super().__init__(
            hass,
            _LOGGER,
            name=f"Météo-France rain for city {entry.title}",
            config_entry=entry,
            update_interval=SCAN_INTERVAL_RAIN,
        )
        self._client = client

    @override
    async def _async_update_data(self) -> Rain:
        """Get data from Meteo-France rain."""
        position = entry_position(self.hass, self.config_entry)
        try:
            return await self.hass.async_add_executor_job(
                self._client.get_rain, *position
            )
        except RequestException as err:
            raise UpdateFailed(
                translation_domain=DOMAIN, translation_key="update_failed"
            ) from err


class MeteoFranceAlertUpdateCoordinator(DataUpdateCoordinator[CurrentPhenomenons]):
    """Coordinator for Meteo-France alert data."""

    config_entry: MeteoFranceConfigEntry

    def __init__(
        self,
        hass: HomeAssistant,
        entry: MeteoFranceConfigEntry,
        client: MeteoFranceClient,
        department: str,
    ) -> None:
        """Initialize the coordinator."""
        super().__init__(
            hass,
            _LOGGER,
            name=f"Météo-France alert for department {department}",
            config_entry=entry,
            update_interval=SCAN_INTERVAL,
        )
        self._client = client
        self._department = department

    @override
    async def _async_update_data(self) -> CurrentPhenomenons:
        """Get data from Meteo-France alert."""
        try:
            return await self.hass.async_add_executor_job(
                self._client.get_warning_current_phenomenons, self._department, 0, True
            )
        except RequestException as err:
            raise UpdateFailed(
                translation_domain=DOMAIN, translation_key="update_failed"
            ) from err


class MeteoFranceTrackedAlertUpdateCoordinator(MeteoFranceAlertUpdateCoordinator):
    """Alerts of the department where the tracked entity is, followed as it moves."""

    def __init__(
        self,
        hass: HomeAssistant,
        entry: MeteoFranceConfigEntry,
        client: MeteoFranceClient,
        forecast: MeteoFranceForecastUpdateCoordinator,
    ) -> None:
        """Initialize the coordinator."""
        super().__init__(hass, entry, client, "")
        self.name = f"Météo-France alert for {entry.title}"
        self._forecast = forecast

    @override
    async def _async_update_data(self) -> CurrentPhenomenons:
        """Get the alerts of the department the forecast places the entity in."""
        department = self._forecast.data.position.get("dept")
        if not department or not is_valid_warning_department(department):
            raise UpdateFailed(
                f"No weather alert outside metropolitan France: {department}"
            )
        self._department = department
        return await super()._async_update_data()
