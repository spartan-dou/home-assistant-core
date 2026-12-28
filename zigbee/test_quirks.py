# /// script
# requires-python = ">=3.14"
# dependencies = ["zha==2.5.2", "zha-quirks==2.5.1", "zigpy==2.5.2"]
# ///
"""Simulation hors ligne des signatures relevées dans Zigbee2MQTT."""

import asyncio
from pathlib import Path
from unittest.mock import AsyncMock, MagicMock, patch
from zhaquirks.builder.device import QuirkV2Device

import zhaquirks
import zigpy.device
import zigpy.endpoint
import zigpy.types as t
from zigpy.zcl import foundation
from zha.application.platforms.number import NumberConfigurationEntity
from zhaquirks.tuya import TuyaDatapointData


def simuler(
    fabricant: str,
    modele: str,
    clusters: list[int],
    type_appareil: int = 0x0107,
    sorties: tuple[int, ...] = (),
) -> zigpy.endpoint.Endpoint:
    appareil = zigpy.device.ZigbeeDevice(MagicMock(), t.EUI64([1] * 8), 0x1234)
    appareil.manufacturer, appareil.model = fabricant, modele
    point = appareil.add_endpoint(1)
    point.profile_id = 0x0104
    point.device_type = type_appareil
    for identifiant in sorties:
        point.add_output_cluster(identifiant)
    for identifiant in clusters:
        point.add_input_cluster(identifiant)
    return zhaquirks.ZHA_DEVICE_REGISTRY.resolve(appareil).endpoints[1]


async def verifier_volet() -> None:
    point = simuler("_TZ3000_1dd0d5yi", "TS130F", [0, 4, 5, 6, 258], 0x0203, (10, 25))
    definition = point.device._quirk_registry_entry.zha_device_factory.quirk_definition
    (reglage,) = definition.entity_metadata
    assert reglage.attribute_name == "calibration_time"
    assert (reglage.min, reglage.max, reglage.step) == (0, 500, 1)
    cluster = point.in_clusters[reglage.cluster_id]
    entite = MagicMock(
        _cluster=cluster,
        _attribute_name=reglage.attribute_name,
        _multiplier=reglage.multiplier,
    )
    for secondes in (18, 20, 22, 33, 35, 500):
        cluster.update_attribute(0xF003, secondes * 10)
        assert NumberConfigurationEntity.native_value.fget(entite) == secondes

    succes = foundation.WriteAttributesStatusRecord(status=foundation.Status.SUCCESS)
    cluster._write_attributes = AsyncMock(return_value=[[succes]])
    await NumberConfigurationEntity.async_set_native_value(entite, 33)
    (attribut,) = cluster._write_attributes.await_args.args[0]
    assert (attribut.attrid, attribut.value.value) == (0xF003, 330)
    assert NumberConfigurationEntity.native_value.fget(entite) == 33
    cluster.update_attribute(8, 25)
    assert cluster.get(8) == 75


async def verifier_capteurs() -> None:
    await verifier_volet()
    sonoff = simuler("SONOFF", "SNZB-06P", [0, 3, 1030, 1280, 64599, 64529])
    assert 0x0406 in sonoff.in_clusters and 0x0500 not in sonoff.in_clusters
    assert 0x0025 in sonoff.out_clusters
    assert (
        sonoff.in_clusters[0xFC11].attributes[0x2001].name == "last_illumination_state"
    )

    radar = simuler(
        "_TZ3218_awarhusb", "TS0225", [0, 3, 4, 5, 57346, 16384, 61184, 1280]
    )
    assert 0x0500 in radar.in_clusters
    lumiere = radar.in_clusters[0x0400]
    lumiere._attr_cache.mark_unsupported(lumiere.AttributeDefs.measured_value)
    classe = radar.device._quirk_registry_entry.zha_device_factory.base
    appareil = object.__new__(classe)
    appareil._zigpy_device = radar.device
    radar.in_clusters[0].read_attributes = AsyncMock()
    radar.in_clusters[0xEF00].command = AsyncMock()
    with patch.object(QuirkV2Device, "async_initialize", new_callable=AsyncMock):
        await appareil.async_initialize(from_cache=True)
        assert not lumiere.is_attribute_unsupported(0)
        radar.in_clusters[0].read_attributes.assert_not_awaited()
        await appareil.async_initialize()
    radar.in_clusters[0].read_attributes.assert_awaited_once_with(
        [4, 0, 1, 5, 7, 65534], split_requests=False
    )
    radar.in_clusters[0xEF00].command.assert_awaited_once_with(3)
    for identifiant, trame, attribut, valeur in (
        (0x0400, "18010a000021214e", "measured_value", 20001),
        (0x0400, "08250a00002164740000", "measured_value", 0x7464),
        (0x0400, "082d0a000021fa780000", "measured_value", 0x78FA),
        (0x0400, "08290a000021677e0000", "measured_value", 0x7E67),
        (0x0400, "082a0a00002100000000", "measured_value", 0),
        (0xE002, "18020a04e02003", "mouvement", 3),
        (0xE002, "18030a05e02005", "immobile", 5),
    ):
        cluster = radar.in_clusters[identifiant]
        with patch.object(cluster, "send_default_rsp"):
            cluster.handle_message(*cluster.deserialize(bytes.fromhex(trame)))
        assert cluster.get(attribut) == valeur

    compteur = simuler("_TZE284_81yrt3lo", "TS0601", [4, 5, 61184, 0, 60672])
    for point, trame, attribut, valeur in (
        (radar, "650200040000001e", "delai", 30),
        (compteur, "70020004000008fc", "tension", 2300),
        (compteur, "6a02000400003039", "consommation_a", 12345),
        (compteur, "6d02000400000064", "injection_b", 100),
        (compteur, "6804000101", "production_b", True),
    ):
        cluster = point.in_clusters[0xEF00]
        donnee, reste = TuyaDatapointData.deserialize(bytes.fromhex(trame))
        assert not reste
        cluster._dp_2_attr_update(donnee)
        assert cluster.get(attribut) == valeur


def test_capteurs_zha() -> None:
    zhaquirks.setup(str(Path(__file__).parent / "quirks"))
    asyncio.run(verifier_capteurs())


if __name__ == "__main__":
    test_capteurs_zha()
