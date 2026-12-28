"""Expose la durée du volet Tuya TS130F en secondes."""

from zhaquirks.builder import NumberDeviceClass, QuirkBuilder, UnitOfTime
from zhaquirks.tuya.ts130f import TuyaCoveringCluster, TuyaWithBacklightOnOffCluster


(
    QuirkBuilder("_TZ3000_1dd0d5yi", "TS130F")
    .replaces(TuyaWithBacklightOnOffCluster)
    .replaces(TuyaCoveringCluster)
    .number(
        attribute_name=TuyaCoveringCluster.AttributeDefs.calibration_time.name,
        cluster_id=TuyaCoveringCluster.cluster_id,
        min_value=0,
        max_value=500,
        multiplier=0.1,
        step=1,
        unit=UnitOfTime.SECONDS,
        device_class=NumberDeviceClass.DURATION,
        translation_key="calibration_time",
        fallback_name="Durée de calibration",
    )
    .add_to_registry()
)
