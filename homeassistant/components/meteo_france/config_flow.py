"""Config flow to configure the Meteo-France integration."""

import logging
from typing import Any, override

from meteofrance_api.client import MeteoFranceClient
from meteofrance_api.model import Place
import probatio
from requests import RequestException

from homeassistant.config_entries import ConfigFlow, ConfigFlowResult
from homeassistant.const import (
    ATTR_LATITUDE,
    ATTR_LONGITUDE,
    CONF_LATITUDE,
    CONF_LONGITUDE,
)
from homeassistant.core import callback
from homeassistant.helpers.selector import EntitySelector, EntitySelectorConfig

from .const import CONF_CITY, CONF_TRACKED_ENTITY, DOMAIN

_LOGGER = logging.getLogger(__name__)


class MeteoFranceFlowHandler(ConfigFlow, domain=DOMAIN):
    """Handle a Meteo-France config flow."""

    VERSION = 1

    def __init__(self) -> None:
        """Init MeteoFranceFlowHandler."""
        self.places: list[Place] = []

    @callback
    def _show_setup_form(
        self,
        user_input: dict[str, Any] | None = None,
        errors: dict[str, str] | None = None,
    ) -> ConfigFlowResult:
        """Show the setup form to the user."""

        if user_input is None:
            user_input = {}

        return self.async_show_form(
            step_id="user",
            data_schema=probatio.Schema(
                {
                    # Optional so the form can be sent with only a tracker.
                    probatio.Optional(
                        CONF_CITY, default=user_input.get(CONF_CITY, "")
                    ): str,
                    probatio.Optional(CONF_TRACKED_ENTITY): EntitySelector(
                        EntitySelectorConfig(domain=["person", "device_tracker"])
                    ),
                }
            ),
            errors=errors or {},
        )

    @override
    async def async_step_user(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Handle a flow initiated by the user."""
        errors: dict[str, str] = {}

        if user_input is None:
            return self._show_setup_form(user_input, errors)

        if tracked := user_input.get(CONF_TRACKED_ENTITY):
            return await self._async_create_tracked(user_input, tracked)

        city = user_input.get(CONF_CITY, "").strip()  # City name or postal code
        if not city:
            return self._show_setup_form(user_input, {"base": "city_or_tracker"})
        latitude = user_input.get(CONF_LATITUDE)
        longitude = user_input.get(CONF_LONGITUDE)

        if not latitude:
            client = MeteoFranceClient()
            try:
                self.places = await self.hass.async_add_executor_job(
                    client.search_places, city
                )
            except RequestException:
                errors["base"] = "cannot_connect"
                return self._show_setup_form(user_input, errors)
            _LOGGER.debug("Places search result: %s", self.places)
            if not self.places:
                errors[CONF_CITY] = "empty"
                return self._show_setup_form(user_input, errors)

            return await self.async_step_cities()

        # Check if already configured
        await self.async_set_unique_id(f"{latitude}, {longitude}")
        self._abort_if_unique_id_configured()

        return self.async_create_entry(
            title=city,
            data={CONF_LATITUDE: latitude, CONF_LONGITUDE: longitude},
        )

    async def async_step_cities(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Step where the user choose the city from the API search results."""
        if not user_input:
            if len(self.places) > 1:
                places_for_form: dict[str, str] = {}
                for place in self.places:
                    places_for_form[_build_place_key(place)] = f"{place}"

                return self.async_show_form(
                    step_id="cities",
                    data_schema=probatio.Schema(
                        {
                            probatio.Required(CONF_CITY): probatio.All(
                                probatio.Coerce(str), probatio.In(places_for_form)
                            )
                        }
                    ),
                )
            user_input = {CONF_CITY: _build_place_key(self.places[0])}

        city_infos = user_input[CONF_CITY].split(";")
        return await self.async_step_user(
            {
                CONF_CITY: city_infos[0],
                CONF_LATITUDE: city_infos[1],
                CONF_LONGITUDE: city_infos[2],
            }
        )

    async def _async_create_tracked(
        self, user_input: dict[str, Any], tracked: str
    ) -> ConfigFlowResult:
        """Follow a person or device tracker instead of a city."""
        state = self.hass.states.get(tracked)
        if (
            state is None
            or state.attributes.get(ATTR_LATITUDE) is None
            or state.attributes.get(ATTR_LONGITUDE) is None
        ):
            return self._show_setup_form(
                user_input, {CONF_TRACKED_ENTITY: "no_position"}
            )
        await self.async_set_unique_id(f"tracked_{tracked}")
        self._abort_if_unique_id_configured()
        return self.async_create_entry(
            title=f"Position {state.name}", data={CONF_TRACKED_ENTITY: tracked}
        )


def _build_place_key(place: Place) -> str:
    return f"{place};{place.latitude};{place.longitude}"
