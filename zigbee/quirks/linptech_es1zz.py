"""Linptech ES1ZZ(TY), présence IAS et réglages radar."""

import logging

import zigpy.types as t
from zigpy.exceptions import ZigbeeException
from zhaquirks import LocalDataCluster
from zhaquirks.builder.device import QuirkV2Device
from zigpy.zcl.clusters.measurement import IlluminanceMeasurement
from zigpy.zcl import foundation
from zigpy.zcl.foundation import BaseAttributeDefs, ZCLAttributeDef
from zhaquirks.builder import SensorDeviceClass, SensorStateClass
from zhaquirks.clusters import CustomCluster
from zhaquirks.tuya.builder import TuyaQuirkBuilder


class EclairementLinptech(LocalDataCluster, IlluminanceMeasurement):
    """Le firmware refuse les lectures de 0x0400 mais envoie des rapports."""

    _VALID_ATTRIBUTES = {IlluminanceMeasurement.AttributeDefs.measured_value.id}

    def deserialize(
        self, data: bytes
    ) -> tuple[foundation.ZCLHeader, foundation.CommandSchema | bytes]:
        # Le firmware 1.0.5 complète la valeur uint16 par deux octets nuls.
        # Zigpy les interprète comme un second attribut sans type.
        if (
            len(data) == 10
            and data[0] in (0x08, 0x18)
            and data[2:6] == b"\x0a\x00\x00\x21"
            and data[8:] == b"\x00\x00"
        ):
            data = data[:8]
        return super().deserialize(data)


class Linptech(QuirkV2Device):
    """Initialise aussi les radars déjà associés avant la mise à jour."""

    async def async_initialize(self, from_cache: bool = False) -> None:
        clusters = self.device.endpoints[1].in_clusters
        lumiere = clusters[0x0400]
        # Le statut UNSUPPORTED_ATTRIBUTE persiste après un redémarrage de ZHA.
        lumiere._attr_cache.remove_unsupported(lumiere.AttributeDefs.measured_value)
        await super().async_initialize(from_cache=from_cache)
        if from_cache:
            return

        for requete in (
            self.device.spell_attribute_reads,
            self.device.spell_data_query,
        ):
            try:
                await requete()
            except (ZigbeeException, TimeoutError) as exc:
                logging.getLogger(__name__).warning(
                    "Initialisation Linptech %s : %s", requete.__name__, exc
                )


class RadarLinptech(CustomCluster):
    cluster_id = 0xE002
    ep_attribute = "radar_linptech"

    class AttributeDefs(BaseAttributeDefs):
        maintien = ZCLAttributeDef(id=0xE001, type=t.uint16_t, manufacturer_code=None)
        mouvement = ZCLAttributeDef(id=0xE004, type=t.uint8_t, manufacturer_code=None)
        immobile = ZCLAttributeDef(id=0xE005, type=t.uint8_t, manufacturer_code=None)
        voyant = ZCLAttributeDef(id=0xE009, type=t.Bool, manufacturer_code=None)
        distance = ZCLAttributeDef(id=0xE00A, type=t.uint16_t, manufacturer_code=None)
        portee = ZCLAttributeDef(id=0xE00B, type=t.uint16_t, manufacturer_code=None)


radar = (
    TuyaQuirkBuilder("_TZ3218_awarhusb", "TS0225")
    # Le radar envoie des rapports sur 0x0400 sans annoncer ce cluster.
    .adds(EclairementLinptech)
    .tuya_enchantment()
    .zha_device_class(Linptech)
    .replaces(RadarLinptech)
    .tuya_number(
        101,
        t.uint32_t,
        "delai",
        min_value=0,
        max_value=10000,
        step=1,
        unit="s",
        translation_key="delai",
        fallback_name="Délai de détection",
    )
    .switch(
        attribute_name="voyant",
        cluster_id=RadarLinptech.cluster_id,
        translation_key="voyant",
        fallback_name="Voyant de présence",
    )
)
for attribut, libelle, maximum, pas, unite in (
    ("mouvement", "Sensibilité au mouvement", 5, 1, None),
    ("immobile", "Sensibilité à la présence immobile", 5, 1, None),
    ("portee", "Portée du radar", 600, 75, "cm"),
):
    radar.number(
        attribute_name=attribut,
        cluster_id=RadarLinptech.cluster_id,
        min_value=0,
        max_value=maximum,
        step=pas,
        unit=unite,
        translation_key=attribut,
        fallback_name=libelle,
    )
for attribut, libelle, classe, unite in (
    ("distance", "Distance de la cible", SensorDeviceClass.DISTANCE, "cm"),
    ("maintien", "Maintien de la présence", SensorDeviceClass.DURATION, "min"),
):
    radar.sensor(
        attribute_name=attribut,
        cluster_id=RadarLinptech.cluster_id,
        device_class=classe,
        state_class=SensorStateClass.MEASUREMENT,
        unit=unite,
        translation_key=attribut,
        fallback_name=libelle,
    )
radar.add_to_registry()
