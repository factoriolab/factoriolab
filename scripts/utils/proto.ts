import { BeaconJson } from '~/data/schema/beacon';
import { BeltJson } from '~/data/schema/belt';
import { InserterJson } from '~/data/schema/inserter';
import { ModuleEffect } from '~/data/schema/module';
import { SiloJson } from '~/data/schema/silo';
import { WagonJson } from '~/data/schema/wagon';
import { rational } from '~/rational/rational';
import { coalesce } from '~/utils/nullish';
import { clamp } from '~/utils/number';

import * as M from '../factorio.models';
import * as D from '../factorio-build.models';
import { getDisallowedEffects } from './data';
import { getEnergyInMJ, getPowerInKw, round } from './power';

export function getBeacon(
  proto: M.BeaconPrototype,
  abnormalQualities: M.QualityPrototype[],
): BeaconJson {
  const usage = getPowerInKw(proto.energy_usage);
  const beacon: BeaconJson = {
    effectivity: proto.distribution_effectivity,
    modules: proto.module_slots,
    range: proto.supply_area_distance,
    usage,
    disallowedEffects: getDisallowedEffects(proto.allowed_effects, true),
    size: getEntitySize(proto),
    profile: proto.profile,
  };

  if (abnormalQualities.length) {
    const qualityRecord: Record<string, Partial<BeaconJson>> = {};
    for (const quality of abnormalQualities) {
      const variant: Partial<BeaconJson> = {};

      if (proto.distribution_effectivity_bonus_per_quality_level) {
        const qEffectivity =
          proto.distribution_effectivity +
          quality.level *
            proto.distribution_effectivity_bonus_per_quality_level;
        if (qEffectivity !== beacon.effectivity)
          variant.effectivity = qEffectivity;
      }

      if (proto.quality_affects_module_slots) {
        const multiplier = quality.beacon_module_slots_bonus ?? quality.level;
        const qModules = proto.module_slots + multiplier;
        if (qModules !== beacon.modules) variant.modules = qModules;
      }

      if (proto.quality_affects_supply_area_distance) {
        const multiplier =
          quality.beacon_supply_area_distance_bonus ??
          clamp(quality.level, 0, 64);
        const qRange = proto.supply_area_distance + multiplier;
        if (qRange !== beacon.range) variant.range = qRange;
      }

      if (quality.beacon_power_usage_multiplier && usage) {
        const qUsage = usage * quality.beacon_power_usage_multiplier;
        if (qUsage !== beacon.usage) variant.usage = qUsage;
      }

      if (Object.keys(variant).length) qualityRecord[quality.name] = variant;
    }

    if (Object.keys(qualityRecord).length) beacon.qualityRecord = qualityRecord;
  }

  return beacon;
}

export function getBelt(proto: M.TransportBeltPrototype): BeltJson {
  return { itemTypes: [D.ITEM_TYPE], speed: proto.speed * 480 };
}

export function getPipe(
  proto: M.PumpPrototype,
  abnormalQualities: M.QualityPrototype[],
): BeltJson {
  const speed = proto.pumping_speed * 60;
  const belt: BeltJson = { itemTypes: [D.FLUID_TYPE], speed };

  if (abnormalQualities.length) {
    const qualityRecord: Record<string, Partial<BeltJson>> = {};

    for (const quality of abnormalQualities) {
      const variant: Partial<BeltJson> = {};

      const qSpeed = speed * getDefaultMultiplier(quality);
      if (qSpeed !== speed) variant.speed = qSpeed;

      if (Object.keys(variant).length) qualityRecord[quality.name] = variant;
    }

    if (Object.keys(qualityRecord).length) belt.qualityRecord = qualityRecord;
  }

  return belt;
}

export function getCargoWagon(
  proto: M.CargoWagonPrototype,
  abnormalQualities: M.QualityPrototype[],
): WagonJson {
  const capacity = proto.inventory_size;
  const wagon: WagonJson = {
    itemTypes: [D.ITEM_TYPE],
    capacity,
    capacityType: 'stacks',
  };

  if (proto.quality_affects_inventory_size && abnormalQualities.length) {
    const qualityRecord: Record<string, Partial<WagonJson>> = {};

    for (const quality of abnormalQualities) {
      const variant: Partial<WagonJson> = {};

      const qCapacity =
        capacity *
        coalesce(
          quality.cargo_wagon_inventory_size_multiplier,
          getDefaultMultiplier(quality),
        );
      if (qCapacity !== capacity) variant.capacity = qCapacity;

      if (Object.keys(variant).length) qualityRecord[quality.name] = variant;
    }

    if (Object.keys(qualityRecord).length) wagon.qualityRecord = qualityRecord;
  }

  return wagon;
}

export function getFluidWagon(
  proto: M.FluidWagonPrototype,
  abnormalQualities: M.QualityPrototype[],
): WagonJson {
  const capacity = proto.capacity;
  const wagon: WagonJson = { itemTypes: [D.FLUID_TYPE], capacity };

  if (proto.quality_affects_capacity && abnormalQualities.length) {
    const qualityRecord: Record<string, Partial<WagonJson>> = {};

    for (const quality of abnormalQualities) {
      const variant: Partial<WagonJson> = {};

      const qCapacity =
        capacity *
        coalesce(
          quality.fluid_wagon_capacity_multiplier,
          getDefaultMultiplier(quality),
        );
      if (qCapacity !== capacity) variant.capacity = qCapacity;

      if (Object.keys(variant).length) qualityRecord[quality.name] = variant;
    }

    if (Object.keys(qualityRecord).length) wagon.qualityRecord = qualityRecord;
  }

  return wagon;
}

export function getInserter(
  proto: M.InserterPrototype,
  abnormalQualities: M.QualityPrototype[],
): InserterJson {
  // const speed = proto.rotation_speed * 360 * 60;
  const ticksPerRotation = rational(
    Math.floor(1 / proto.rotation_speed / 2) * 2,
  );
  const rotationsPerSec = ticksPerRotation.reciprocal().mul(rational(60n));
  const degreesPerSec = rotationsPerSec.mul(rational(360n));
  const inserter: InserterJson = {
    speed: degreesPerSec.toString(),
    stack: proto.stack_size_bonus,
  };
  if (proto.bulk) inserter.category = 'bulk';
  if (proto.uses_inserter_stack_size_bonus === false)
    inserter.ignoresBonus = true;

  if (abnormalQualities.length) {
    const qualityRecord: Record<string, Partial<InserterJson>> = {};

    for (const quality of abnormalQualities) {
      const variant: Partial<InserterJson> = {};

      const qSpeed = degreesPerSec.mul(
        rational(
          quality.inserter_speed_multiplier ?? getDefaultMultiplier(quality),
        ),
      );
      if (!qSpeed.eq(degreesPerSec)) variant.speed = qSpeed.toString();

      if (Object.keys(variant).length) qualityRecord[quality.name] = variant;
    }

    if (Object.keys(qualityRecord).length)
      inserter.qualityRecord = qualityRecord;
  }

  return inserter;
}

export function getMachineDisallowedEffects(
  proto: D.MachineProto,
): ModuleEffect[] | undefined {
  if (
    M.isBoilerPrototype(proto) ||
    M.isFusionGeneratorPrototype(proto) ||
    M.isFusionReactorPrototype(proto) ||
    M.isGeneratorPrototype(proto) ||
    M.isOffshorePumpPrototype(proto) ||
    M.isReactorPrototype(proto)
  )
    return undefined;

  return getDisallowedEffects(proto.allowed_effects);
}

export function getMachineDrain(
  proto: D.MachineProto,
  data: D.DataRawDump,
): number | undefined {
  if (proto.energy_source.type !== 'electric') return undefined;

  if (proto.energy_source.drain != null)
    return getPowerInKw(proto.energy_source.drain);

  if (
    M.isAssemblingMachinePrototype(proto) ||
    M.isRocketSiloPrototype(proto) ||
    M.isFurnacePrototype(proto)
  ) {
    const usage = getMachineUsage(proto, data);
    if (usage != null) return usage / 30;
  }

  return undefined;
}

export function getMachineModules(
  proto: D.MachineProto,
  quality?: M.QualityPrototype,
): number | undefined {
  if (
    M.isBoilerPrototype(proto) ||
    M.isFusionGeneratorPrototype(proto) ||
    M.isFusionReactorPrototype(proto) ||
    M.isGeneratorPrototype(proto) ||
    M.isOffshorePumpPrototype(proto) ||
    M.isReactorPrototype(proto) ||
    proto.module_slots == null
  )
    return undefined;

  let modules = proto.module_slots;

  if (quality) {
    if (quality && proto.quality_affects_module_slots) {
      if (M.isLabPrototype(proto)) {
        if (quality.lab_module_slots_bonus)
          modules += quality.lab_module_slots_bonus;
      } else if (M.isMiningDrillPrototype(proto)) {
        if (quality.mining_drill_module_slots_bonus)
          modules += quality.mining_drill_module_slots_bonus;
      } else {
        const module_slots_quality_bonus =
          proto.module_slots_quality_bonus?.[quality.name];
        if (module_slots_quality_bonus) {
          modules += module_slots_quality_bonus;
        } else {
          modules +=
            quality.crafting_machine_module_slots_bonus ?? quality.level;
        }
      }
    }
  }

  return modules;
}

export function getMachinePollution(
  proto: D.MachineProto,
  quality?: M.QualityPrototype,
): number | undefined {
  if (M.isOffshorePumpPrototype(proto)) return undefined;

  // TODO: Support multiple pollutants
  let pollution = proto.energy_source.emissions_per_minute?.['pollution'];

  if (
    pollution &&
    quality &&
    (M.isBoilerPrototype(proto) ||
      M.isReactorPrototype(proto) ||
      M.isFusionReactorPrototype(proto))
  )
    pollution *= getDefaultMultiplier(quality);

  return pollution;
}

export function getMachineSilo(
  proto: D.MachineProto,
  dataRaw: D.DataRawDump,
  quality?: M.QualityPrototype,
): SiloJson | undefined {
  if (M.isRocketSiloPrototype(proto)) {
    return {
      parts: proto.rocket_parts_required,
      launch: getRocketLaunchTime(proto, dataRaw, quality?.level),
      buffered: true,
    };
  }

  return undefined;
}

export function getEntitySize(
  proto: D.MachineProto | M.BeaconPrototype,
): [number, number] {
  if (proto.collision_box === undefined) return [0, 0];

  // MapPositions can be arrays or objects
  let left: number, top: number, right: number, bottom: number;
  if (Array.isArray(proto.collision_box)) {
    const [topLeft, bottomRight] = proto.collision_box;
    [left, top] = Array.isArray(topLeft) ? topLeft : [topLeft.x, topLeft.y];
    [right, bottom] = Array.isArray(bottomRight)
      ? bottomRight
      : [bottomRight.x, bottomRight.y];
  } else {
    const leftTop = proto.collision_box.left_top;
    [left, top] = Array.isArray(leftTop) ? leftTop : [leftTop.x, leftTop.y];
    const rightBottom = proto.collision_box.right_bottom;
    [right, bottom] = Array.isArray(rightBottom)
      ? rightBottom
      : [rightBottom.x, rightBottom.y];
  }

  if (proto.flags?.includes('placeable-off-grid'))
    return [right - left, bottom - top];

  // tile_width and tile_height default to collision box dimensions rounded up.
  // Only their parities (odd/even) matter
  const widthEven = ((proto.tile_width ?? Math.ceil(right - left)) & 1) === 0;
  const heightEven = ((proto.tile_height ?? Math.ceil(bottom - top)) & 1) === 0;
  // Count tile centers occluded by collision box
  let tileWidth, tileHeight;
  if (widthEven) {
    // Box origin is offset 0.5 from tile centers
    tileWidth = Math.floor(0.5 - left) + Math.floor(0.5 + right);
  } else {
    // Add 1 for the box's {0, 0}
    tileWidth = 1 + Math.floor(-left) + Math.floor(right);
  }

  if (heightEven) tileHeight = Math.floor(0.5 - top) + Math.floor(0.5 + bottom);
  else tileHeight = 1 + Math.floor(-top) + Math.floor(bottom);

  return [tileWidth, tileHeight];
}

export function getMachineSpeed(
  proto: D.MachineProto,
  quality?: M.QualityPrototype,
): number {
  let speed: number;
  if (
    M.isFusionGeneratorPrototype(proto) ||
    M.isFusionReactorPrototype(proto) ||
    M.isGeneratorPrototype(proto) ||
    M.isOffshorePumpPrototype(proto) ||
    M.isReactorPrototype(proto)
  ) {
    speed = 1;

    if (quality) speed *= getDefaultMultiplier(quality);
  } else if (M.isBoilerPrototype(proto)) {
    speed = 1;

    if (quality) speed *= getDefaultMultiplier(quality);
  } else if (M.isLabPrototype(proto)) {
    speed = proto.researching_speed ?? 1;

    if (quality) {
      const multiplier =
        quality.lab_research_speed_multiplier ?? getDefaultMultiplier(quality);
      speed *= multiplier;
    }
  } else if (M.isMiningDrillPrototype(proto)) speed = proto.mining_speed;
  else {
    speed = proto.crafting_speed;

    if (quality) {
      const crafting_speed_quality_multiplier =
        proto.crafting_speed_quality_multiplier?.[quality.name];
      if (crafting_speed_quality_multiplier)
        speed *= crafting_speed_quality_multiplier;
      else
        speed *=
          quality.crafting_machine_speed_multiplier ??
          getDefaultMultiplier(quality);
    }
  }

  return speed;
}

export function getMachineUsage(
  proto: D.MachineProto,
  data: D.DataRawDump,
  quality?: M.QualityPrototype,
): number | undefined {
  if (proto.energy_source.type !== 'electric') return undefined;
  return getMachinePower(proto, data, quality);
}

export function getMachineBurner(
  proto: D.MachineProto,
  data: D.DataRawDump,
  quality?: M.QualityPrototype,
): number | undefined {
  if (M.isFusionReactorPrototype(proto) && proto.output_fluid_box.filter) {
    const fluid = data.fluid[proto.output_fluid_box.filter];
    if (fluid.default_temperature && fluid.heat_capacity != null) {
      const fluidPerSec = proto.max_fluid_usage * 60;
      const kJEnergy = getEnergyInMJ(fluid.heat_capacity) * 1000;
      let energy = fluidPerSec * fluid.default_temperature * kJEnergy;
      if (energy && quality) energy *= getDefaultMultiplier(quality);
      return energy;
    }
  }

  if (proto.energy_source.type !== 'burner') return undefined;
  return getMachinePower(proto, data, quality);
}

export function getMachineHeat(
  proto: D.MachineProto,
  data: D.DataRawDump,
  quality?: M.QualityPrototype,
): number | undefined {
  if (proto.energy_source.type !== 'heat') return undefined;
  return getMachinePower(proto, data, quality);
}

export function getMachinePower(
  proto: D.MachineProto,
  data: D.DataRawDump,
  quality?: M.QualityPrototype,
): number | undefined {
  let usage: number | undefined;
  if (M.isBoilerPrototype(proto)) {
    usage = getPowerInKw(proto.energy_consumption);
    if (usage && quality) usage *= getDefaultMultiplier(quality);
  } else if (M.isReactorPrototype(proto)) {
    usage = getPowerInKw(proto.consumption);
    /**
     * Where relevant, divide by effectivity - we are looking for power usage,
     * not output. Treat effectivity bonus as a baseEffect on the machine.
     */
    if (usage && M.isBurnerEnergySource(proto.energy_source))
      usage /= proto.energy_source.effectivity ?? 1;
    if (usage && quality) usage *= getDefaultMultiplier(quality);
  } else if (M.isFusionReactorPrototype(proto))
    usage = getPowerInKw(proto.power_input);
  else if (M.isFusionGeneratorPrototype(proto)) {
    usage = getPowerInKw(proto.energy_source.output_flow_limit ?? '');
    if (usage != null) usage *= -(proto.effectivity ?? 1);
    if (usage && quality) usage *= getDefaultMultiplier(quality);
  } else if (M.isGeneratorPrototype(proto)) {
    if (proto.fluid_box.filter) {
      const fluid = data.fluid[proto.fluid_box.filter];
      const fluidUsagePerSec = proto.fluid_usage_per_tick * 60;
      const inputMJ = getEnergyInMJ(fluid.heat_capacity ?? '1KJ');
      const diff = proto.maximum_temperature - fluid.default_temperature;
      if (diff < 0) return undefined;
      usage = round(inputMJ * diff * fluidUsagePerSec * 1000, 10);
      usage *= -(proto.effectivity ?? 1);
      if (quality) usage *= getDefaultMultiplier(quality);
    }
  } else usage = getPowerInKw(proto.energy_usage);

  return usage;
}

export function getMachineBaseEffect(
  proto: D.MachineProto,
): Partial<Record<ModuleEffect, number>> | undefined {
  if (M.isReactorPrototype(proto)) {
    if (M.isBurnerEnergySource(proto.energy_source)) {
      const effectivity = proto.energy_source.effectivity ?? 1;
      if (effectivity !== 1) return { productivity: effectivity - 1 };
    }

    return undefined;
  }

  if (
    M.isBoilerPrototype(proto) ||
    M.isFusionReactorPrototype(proto) ||
    M.isFusionGeneratorPrototype(proto) ||
    M.isGeneratorPrototype(proto) ||
    M.isOffshorePumpPrototype(proto) ||
    // M.isReactorPrototype(proto) ||
    proto.effect_receiver?.base_effect == null
  )
    return undefined;

  const eff = proto.effect_receiver.base_effect;
  const result: Partial<Record<ModuleEffect, number>> = {};
  if (eff.consumption) result.consumption = eff.consumption;
  if (eff.pollution) result.pollution = eff.pollution;
  if (eff.productivity) result.productivity = eff.productivity;
  if (eff.quality) result.quality = eff.quality;
  if (eff.speed) result.speed = eff.speed;
  return result;
}

export function getMachineIngredientUsage(
  proto: D.MachineProto,
): number | undefined {
  if (
    M.isLabPrototype(proto) &&
    proto.science_pack_drain_rate_percent &&
    proto.science_pack_drain_rate_percent !== 100
  )
    return proto.science_pack_drain_rate_percent / 100;

  return undefined;
}

export function getMachineNeighborBonus(
  proto: D.MachineProto,
): number | undefined {
  if (M.isReactorPrototype(proto) || M.isFusionReactorPrototype(proto))
    return (proto.neighbour_bonus ?? 1) * 100 || undefined;

  return undefined;
}

export function getRecipeDisallowedEffects(
  proto: M.RecipePrototype,
): ModuleEffect[] | undefined {
  const disallowedEffects: ModuleEffect[] = [];

  if (proto.allow_consumption === false) disallowedEffects.push('consumption');
  if (proto.allow_pollution === false) disallowedEffects.push('pollution');
  if (proto.allow_quality === false) disallowedEffects.push('quality');
  if (proto.allow_speed === false) disallowedEffects.push('speed');

  if (!proto.allow_productivity) disallowedEffects.push('productivity');

  if (disallowedEffects.length) return disallowedEffects;
  return undefined;
}

export function getDefaultMultiplier(proto: M.QualityPrototype): number {
  return proto.default_multiplier ?? 1 + 0.3 * proto.level;
}

export function getRocketLaunchTime(
  proto: M.RocketSiloPrototype,
  dataRaw: D.DataRawDump,
  qualityLevel = 0,
): number {
  const rocket = dataRaw['rocket-silo-rocket'][proto.rocket_entity];

  let launch = 0;

  // Skip steps: Lights blinking open, Doors opening

  // Doors opened
  launch += (proto.rocket_rising_delay ?? 30) + 1;
  // Rocket rising
  const risingSpeed =
    rocket.rising_speed *
    (1 +
      (proto.rocket_rising_speed_modifier_per_quality_level ?? 0) *
        qualityLevel);
  launch += 1 / risingSpeed + 1;
  // Rocket ready
  launch += 14; // Estimate for satellite inserter swing time
  // Launch started
  launch += (proto.launch_wait_time ?? 120) + 1;
  // Engine starting
  const engineStartingSpeed =
    rocket.engine_starting_speed *
    (1 +
      (proto.rocket_engine_starting_speed_modifier_per_quality_level ?? 0) *
        qualityLevel);
  launch += 1 / engineStartingSpeed + 1;
  // Rocket flying
  const rocketFlightThreshold = 0.5;
  launch +=
    Math.log(
      1 +
        (rocketFlightThreshold * rocket.flying_acceleration) /
          rocket.flying_speed,
    ) / Math.log(1 + rocket.flying_acceleration);

  // Skip steps: Lights blinking close, Doors closing

  launch = Math.floor(launch + 0.5);

  return launch;
}
