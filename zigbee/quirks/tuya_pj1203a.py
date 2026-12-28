"""Tuya PJ-1203A à deux pinces, mesures indépendantes par voie."""

import zigpy.types as t
from zhaquirks.builder import SensorDeviceClass, SensorStateClass
from zhaquirks.tuya.builder import TuyaQuirkBuilder


compteur = TuyaQuirkBuilder("_TZE284_81yrt3lo", "TS0601").tuya_enchantment()


def mesure(dp, attribut, libelle, classe, unite, diviseur):
    compteur.tuya_sensor(
        dp,
        attribut,
        t.uint32_t,
        divisor=diviseur,
        device_class=classe,
        state_class=(
            SensorStateClass.TOTAL_INCREASING
            if classe == SensorDeviceClass.ENERGY
            else SensorStateClass.MEASUREMENT
        ),
        unit=unite,
        translation_key=attribut,
        fallback_name=libelle,
    )


mesure(111, "frequence", "Fréquence", SensorDeviceClass.FREQUENCY, "Hz", 100)
mesure(112, "tension", "Tension", SensorDeviceClass.VOLTAGE, "V", 10)
for voie, puissance, sens, courant, facteur, achat, injection in (
    ("A", 101, 102, 113, 110, 106, 107),
    ("B", 105, 104, 114, 121, 108, 109),
):
    suffixe = voie.lower()
    # La puissance arrive en valeur absolue, le sens dans une trame distincte.
    compteur.tuya_binary_sensor(
        dp_id=sens,
        attribute_name=f"production_{suffixe}",
        translation_key=f"production_{suffixe}",
        fallback_name=f"Production {voie}",
    )
    mesure(
        puissance,
        f"puissance_{suffixe}",
        f"Puissance {voie}",
        SensorDeviceClass.POWER,
        "W",
        10,
    )
    mesure(
        courant,
        f"courant_{suffixe}",
        f"Courant {voie}",
        SensorDeviceClass.CURRENT,
        "A",
        1000,
    )
    mesure(
        facteur,
        f"facteur_{suffixe}",
        f"Facteur de puissance {voie}",
        SensorDeviceClass.POWER_FACTOR,
        "%",
        1,
    )
    mesure(
        achat,
        f"consommation_{suffixe}",
        f"Énergie consommée {voie}",
        SensorDeviceClass.ENERGY,
        "kWh",
        100,
    )
    mesure(
        injection,
        f"injection_{suffixe}",
        f"Énergie produite {voie}",
        SensorDeviceClass.ENERGY,
        "kWh",
        100,
    )
compteur.tuya_number(
    129,
    t.uint32_t,
    "intervalle",
    min_value=3,
    max_value=60,
    step=1,
    unit="s",
    translation_key="intervalle",
    fallback_name="Intervalle de mesure",
).skip_configuration().add_to_registry()
