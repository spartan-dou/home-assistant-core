"""Tests for the setup of the Dou's Home cards integration."""

from http import HTTPStatus

import pytest
from pytest_homeassistant.typing import ClientSessionGenerator

from homeassistant.components.dous_home_cards.const import CARDS, DOMAIN, URL_BASE
from homeassistant.components.frontend import DATA_EXTRA_MODULE_URL
from homeassistant.core import HomeAssistant
from homeassistant.setup import async_setup_component


@pytest.fixture(autouse=True)
async def setup_integration(hass: HomeAssistant) -> None:
    """Set up the integration as `dous_home_cards:` in the configuration does."""
    assert await async_setup_component(hass, DOMAIN, {DOMAIN: {}})


def _module_urls(hass: HomeAssistant) -> list[str]:
    return [
        url for url in hass.data[DATA_EXTRA_MODULE_URL].urls if url.startswith(URL_BASE)
    ]


async def test_every_card_is_loaded_in_the_frontend(hass: HomeAssistant) -> None:
    """Each card is a module of every dashboard, versioned to defeat the cache."""
    assert [url.split("?")[0] for url in _module_urls(hass)] == [
        f"{URL_BASE}/{card}" for card in CARDS
    ]
    assert all("?v=" in url for url in _module_urls(hass))


async def test_cards_are_served(
    hass: HomeAssistant, hass_client_no_auth: ClientSessionGenerator
) -> None:
    """The browser fetches a card without a token, as for any frontend file."""
    client = await hass_client_no_auth()

    response = await client.get(_module_urls(hass)[0])

    assert response.status == HTTPStatus.OK
    assert 'customElements.define("meteo-card"' in await response.text()


async def test_other_files_are_not_served(
    hass: HomeAssistant, hass_client_no_auth: ClientSessionGenerator
) -> None:
    """Only the card folder is exposed, not the integration around it."""
    client = await hass_client_no_auth()

    response = await client.get(f"{URL_BASE}/../dous_home_cards/__init__.py")

    assert response.status == HTTPStatus.NOT_FOUND
