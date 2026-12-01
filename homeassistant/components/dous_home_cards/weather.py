"""Météo-France forecast at any position, for the weather card."""

from datetime import UTC, datetime
import time
from typing import Any

from meteofrance_api.client import MeteoFranceClient
from meteofrance_api.helpers import (
    get_warning_text_status_from_indice_color,
    is_valid_warning_department,
    readable_phenomenons_dict,
)
from meteofrance_api.model import CurrentPhenomenons, Forecast, Rain
import probatio
from requests import RequestException

from homeassistant.components import websocket_api
from homeassistant.components.meteo_france.const import CONDITION_MAP
from homeassistant.components.weather import (
    ATTR_CONDITION_CLEAR_NIGHT,
    ATTR_CONDITION_SUNNY,
)
from homeassistant.core import HomeAssistant, callback
from homeassistant.util.hass_dict import HassKey

from .const import DOMAIN

# A phone moving around a town asks for the same forecast: one call per square
# kilometre and per hour, unless the card forces a fresh one.
CACHE_TTL = 3600
DATA_CACHE: HassKey[dict[tuple[float, float], tuple[float, dict[str, Any]]]] = HassKey(
    f"{DOMAIN}_weather_cache"
)


def _kmh(speed: float | None) -> float | None:
    """Météo-France gives m/s, the card shows km/h."""
    return None if speed is None else round(speed * 3.6, 1)


def _iso(timestamp: int) -> str:
    return datetime.fromtimestamp(timestamp, UTC).isoformat()


def _condition(desc: str, force_day: bool = False) -> str:
    condition = CONDITION_MAP.get(desc, desc)
    if force_day and condition == ATTR_CONDITION_CLEAR_NIGHT:
        return ATTR_CONDITION_SUNNY
    return condition


def _probability(forecast: Forecast, *path: str) -> int | None:
    """First known value among the next three probability steps, as the sensors do."""
    for step in forecast.probability_forecast[0:3]:
        value: Any = step
        for key in path:
            value = value[key]
        if value is not None:
            return int(value)
    return None


def _fetch(
    latitude: float, longitude: float
) -> tuple[Forecast, Rain | None, CurrentPhenomenons | None]:
    client = MeteoFranceClient()
    forecast = client.get_forecast(latitude, longitude)
    rain = (
        client.get_rain(latitude, longitude)
        if forecast.position.get("rain_product_available")
        else None
    )
    department = forecast.position.get("dept")
    warning = (
        client.get_warning_current_phenomenons(department, 0, True)
        if department and is_valid_warning_department(department)
        else None
    )
    return forecast, rain, warning


def build(
    forecast: Forecast, rain: Rain | None, warning: CurrentPhenomenons | None
) -> dict[str, Any]:
    """Shape the Météo-France answer like the weather entity and its sensors."""
    current = forecast.current_forecast
    now = time.time()
    wind = current["wind"]
    today = forecast.today_forecast
    return {
        "place": forecast.position.get("name"),
        "department": forecast.position.get("dept"),
        "latitude": forecast.position.get("lat"),
        "longitude": forecast.position.get("lon"),
        "current": {
            "condition": _condition(current["weather"]["desc"]),
            "description": current["weather"]["desc"],
            "temperature": current["T"]["value"],
            "apparent_temperature": current["T"].get("windchill"),
            "humidity": current["humidity"],
            "pressure": current.get("sea_level"),
            "wind_speed": _kmh(wind["speed"]),
            "wind_gust_speed": _kmh(wind.get("gust")),
            "wind_bearing": wind["direction"] if wind["direction"] != -1 else None,
            "uv_index": current.get("uv"),
            "cloud_coverage": current.get("clouds"),
        },
        "hourly": [
            {
                "datetime": _iso(step["dt"]),
                "condition": _condition(step["weather"]["desc"]),
                "temperature": step["T"]["value"],
                "apparent_temperature": step["T"].get("windchill"),
                "humidity": step["humidity"],
                "precipitation": step["rain"].get("1h"),
                "uv_index": step.get("uv"),
                "wind_speed": _kmh(step["wind"]["speed"]),
                "wind_gust_speed": _kmh(step["wind"].get("gust")),
                "wind_bearing": step["wind"]["direction"]
                if step["wind"]["direction"] != -1
                else None,
            }
            for step in forecast.forecast
            if step["dt"] > now - 3600
        ],
        "daily": [
            {
                "datetime": _iso(day["dt"]),
                "condition": _condition(day["weather12H"]["desc"], force_day=True),
                "temperature": day["T"]["max"],
                "templow": day["T"]["min"],
                "humidity": day["humidity"]["max"],
                "precipitation": day["precipitation"]["24h"],
            }
            for day in forecast.daily_forecast
            if day.get("weather12H")
        ],
        "sensors": {
            "condition": current["weather"]["desc"],
            "daily_condition": (today.get("weather12H") or {}).get("desc"),
            "rain_chance": _probability(forecast, "rain", "3h"),
            "snow_chance": _probability(forecast, "snow", "3h"),
            "freeze_chance": _probability(forecast, "freezing"),
            "uv": today.get("uv"),
            "cloud_cover": current.get("clouds"),
        },
        "next_rain": {
            "forecast_time_ref": _iso(rain.forecast[0]["dt"]),
            "1_hour_forecast": {
                f"{int((step['dt'] - rain.forecast[0]['dt']) / 60)} min": step["desc"]
                for step in rain.forecast
            },
        }
        if rain and rain.forecast
        else None,
        "alert": {
            "state": get_warning_text_status_from_indice_color(
                warning.get_domain_max_color()
            ),
            "risks": readable_phenomenons_dict(warning.phenomenons_max_colors),
        }
        if warning
        else None,
    }


@websocket_api.websocket_command(
    {
        "type": f"{DOMAIN}/weather",
        probatio.Required("latitude"): probatio.All(
            probatio.Coerce(float), probatio.Range(min=-90, max=90)
        ),
        probatio.Required("longitude"): probatio.All(
            probatio.Coerce(float), probatio.Range(min=-180, max=180)
        ),
        probatio.Optional("force", default=False): bool,
    }
)
@websocket_api.async_response
async def ws_weather(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Météo-France forecast at the given position, from cache when recent."""
    key = (round(msg["latitude"], 2), round(msg["longitude"], 2))
    cache = hass.data.setdefault(DATA_CACHE, {})
    if (
        not msg["force"]
        and (cached := cache.get(key))
        and time.monotonic() - cached[0] < CACHE_TTL
    ):
        connection.send_result(msg["id"], cached[1])
        return
    try:
        answer = await hass.async_add_executor_job(_fetch, *key)
    except RequestException as err:
        connection.send_error(msg["id"], "unavailable", str(err))
        return
    data = build(*answer)
    cache[key] = (time.monotonic(), data)
    connection.send_result(msg["id"], data)


@callback
def async_setup_weather(hass: HomeAssistant) -> None:
    """Register the command the card calls."""
    websocket_api.async_register_command(hass, ws_weather)
