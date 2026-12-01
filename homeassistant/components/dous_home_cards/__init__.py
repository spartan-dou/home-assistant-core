"""Dou's Home cards: dashboard cards served and loaded by Home Assistant."""

from pathlib import Path

from homeassistant.components.frontend import add_extra_js_url
from homeassistant.components.http import StaticPathConfig
from homeassistant.core import HomeAssistant
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.typing import ConfigType
from homeassistant.loader import async_get_integration

from .const import CARDS, DOMAIN, URL_BASE
from .weather import async_setup_weather

CONFIG_SCHEMA = cv.empty_config_schema(DOMAIN)


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Serve the cards and load them in every dashboard."""
    integration = await async_get_integration(hass, DOMAIN)
    # The version changes with each published series, so browsers fetch the new cards.
    version = integration.version or "dev"
    await hass.http.async_register_static_paths(
        [StaticPathConfig(URL_BASE, str(Path(__file__).parent / "www"), True)]
    )
    for card in CARDS:
        add_extra_js_url(hass, f"{URL_BASE}/{card}?v={version}")
    async_setup_weather(hass)
    return True
