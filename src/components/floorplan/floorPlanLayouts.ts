import type { BuildingId } from '../../context/EnergyDashboardContext';

export type FloorBand =
  | 'ALL'
  | 'Basement & Utility'
  | 'Floor 1'
  | 'Floor 2'
  | 'Floor 4 & Rooftop';

export const FLOOR_BANDS: readonly FloorBand[] = [
  'ALL',
  'Basement & Utility',
  'Floor 1',
  'Floor 2',
  'Floor 4 & Rooftop',
] as const;

export interface ArchitecturalZone {
  id: string;
  facilityId: BuildingId;
  name: string;
  shortLabel: string;
  floorBand: Exclude<FloorBand, 'ALL'>;
  areaSqFt: number;
  baseSharePct: number;
  hvacWeight: number;
  lightingWeight: number;
  rect: { x: number; y: number; w: number; h: number };
  labelPos: { x: number; y: number };
  assetIds: string[];
  assetPins: Record<string, { x: number; y: number }>;
  drillDownDefaults: {
    terminal: string;
    tempC: number;
    humidityPct: number;
    airflowCfm: number;
    valvePct: number;
  };
}

export interface BuildingBlueprint {
  facilityId: BuildingId;
  title: string;
  footprintRect: { x: number; y: number; w: number; h: number };
  corridors: Array<{ x: number; y: number; w: number; h: number; label?: string }>;
  shaftways: Array<{ x: number; y: number; w: number; h: number; label: string }>;
  zones: ArchitecturalZone[];
}

export interface CampusBuildingFootprint {
  facilityId: BuildingId;
  shortName: string;
  rect: { x: number; y: number; w: number; h: number };
}

export const CAMPUS_BUILDING_FOOTPRINTS: CampusBuildingFootprint[] = [
  {
    facilityId: 'FAC-001',
    shortName: 'Building A — Main Office',
    rect: { x: 34, y: 44, w: 250, h: 344 },
  },
  {
    facilityId: 'FAC-002',
    shortName: 'Building B — North Annex',
    rect: { x: 296, y: 44, w: 250, h: 344 },
  },
  {
    facilityId: 'FAC-003',
    shortName: 'Building C — East Lab',
    rect: { x: 557, y: 44, w: 250, h: 344 },
  },
];

export const FLOOR_PLAN_BLUEPRINTS: Record<BuildingId, BuildingBlueprint> = {
  'FAC-001': {
    facilityId: 'FAC-001',
    title: 'Building A — Main Office (145,000 sq ft)',
    footprintRect: { x: 42, y: 46, w: 758, h: 336 },
    corridors: [
      { x: 54, y: 204, w: 734, h: 26, label: 'CENTRAL MAIN CONCOURSE & HVAC RISER CORRIDOR' },
      { x: 356, y: 58, w: 22, h: 146 },
      { x: 484, y: 230, w: 22, h: 140 },
    ],
    shaftways: [
      { x: 546, y: 58, w: 58, h: 66, label: 'ELEV 1' },
      { x: 546, y: 132, w: 58, h: 64, label: 'MEP RISER' },
    ],
    zones: [
      {
        id: 'A-F1-NORTH',
        facilityId: 'FAC-001',
        name: 'Zone A: Floor 1 Lobby & North Wing',
        shortLabel: 'Zone A · North Wing',
        floorBand: 'Floor 1',
        areaSqFt: 28000,
        baseSharePct: 16,
        hvacWeight: 0.9,
        lightingWeight: 1.2,
        rect: { x: 54, y: 58, w: 296, h: 140 },
        labelPos: { x: 66, y: 77 },
        assetIds: ['AST-AHU-01', 'AST-ELV-01'],
        assetPins: {
          'AST-AHU-01': { x: 138, y: 138 },
          'AST-ELV-01': { x: 264, y: 138 },
        },
        drillDownDefaults: {
          terminal: 'AHU-01 / VAV-A-02',
          tempC: 21.8,
          humidityPct: 45,
          airflowCfm: 980,
          valvePct: 48,
        },
      },
      {
        id: 'A-F2-ZONEB',
        facilityId: 'FAC-001',
        name: 'Zone B: Main Offices (Floor 2 Core)',
        shortLabel: 'Zone B · Main Offices',
        floorBand: 'Floor 2',
        areaSqFt: 34000,
        baseSharePct: 24,
        hvacWeight: 1.35,
        lightingWeight: 1.3,
        rect: { x: 384, y: 58, w: 156, h: 140 },
        labelPos: { x: 394, y: 77 },
        assetIds: ['AST-VAV-B04', 'AST-AHU-02'],
        assetPins: {
          'AST-VAV-B04': { x: 430, y: 132 },
          'AST-AHU-02': { x: 500, y: 132 },
        },
        drillDownDefaults: {
          terminal: 'VAV-B-04 / AHU-02',
          tempC: 22.6,
          humidityPct: 49,
          airflowCfm: 1180,
          valvePct: 62,
        },
      },
      {
        id: 'A-F4-ROOF',
        facilityId: 'FAC-001',
        name: 'Rooftop West Bay & Cooling Tower Deck',
        shortLabel: 'Rooftop · Cooling Tower',
        floorBand: 'Floor 4 & Rooftop',
        areaSqFt: 19500,
        baseSharePct: 13,
        hvacWeight: 1.25,
        lightingWeight: 0.4,
        rect: { x: 612, y: 58, w: 176, h: 140 },
        labelPos: { x: 624, y: 77 },
        assetIds: ['AST-CTW-01'],
        assetPins: {
          'AST-CTW-01': { x: 700, y: 136 },
        },
        drillDownDefaults: {
          terminal: 'CTW-01 / Condenser Deck',
          tempC: 28.5,
          humidityPct: 58,
          airflowCfm: 2400,
          valvePct: 71,
        },
      },
      {
        id: 'A-F4-CHILLER',
        facilityId: 'FAC-001',
        name: 'Floor 4 Mechanical Chiller Plant Room',
        shortLabel: 'Floor 4 · Chiller Plant',
        floorBand: 'Floor 4 & Rooftop',
        areaSqFt: 26500,
        baseSharePct: 25,
        hvacWeight: 1.5,
        lightingWeight: 0.5,
        rect: { x: 54, y: 236, w: 256, h: 134 },
        labelPos: { x: 66, y: 255 },
        assetIds: ['AST-CHW-02-MTR', 'AST-CHW-01', 'AST-CHW-02'],
        assetPins: {
          'AST-CHW-02-MTR': { x: 108, y: 314 },
          'AST-CHW-01': { x: 184, y: 314 },
          'AST-CHW-02': { x: 260, y: 314 },
        },
        drillDownDefaults: {
          terminal: 'CHW-01 / CHW-02 Loop',
          tempC: 19.2,
          humidityPct: 44,
          airflowCfm: 1650,
          valvePct: 76,
        },
      },
      {
        id: 'A-BSM-PUMP',
        facilityId: 'FAC-001',
        name: 'Basement Chilled-Water Pump Stations A & B',
        shortLabel: 'Basement · Pump Bay',
        floorBand: 'Basement & Utility',
        areaSqFt: 19000,
        baseSharePct: 12,
        hvacWeight: 1.1,
        lightingWeight: 0.4,
        rect: { x: 318, y: 236, w: 160, h: 134 },
        labelPos: { x: 328, y: 255 },
        assetIds: ['AST-PMP-04', 'AST-PMP-01'],
        assetPins: {
          'AST-PMP-04': { x: 362, y: 314 },
          'AST-PMP-01': { x: 436, y: 314 },
        },
        drillDownDefaults: {
          terminal: 'PMP-01 / PMP-04 Header',
          tempC: 23.1,
          humidityPct: 52,
          airflowCfm: 840,
          valvePct: 65,
        },
      },
      {
        id: 'A-UTL-SUB',
        facilityId: 'FAC-001',
        name: 'Substation Bay 1 & Exterior Generator Enclosure',
        shortLabel: 'Utility · Substation & Gen',
        floorBand: 'Basement & Utility',
        areaSqFt: 18000,
        baseSharePct: 10,
        hvacWeight: 0.5,
        lightingWeight: 0.35,
        rect: { x: 512, y: 236, w: 276, h: 134 },
        labelPos: { x: 524, y: 255 },
        assetIds: ['AST-TRF-01', 'AST-GEN-01'],
        assetPins: {
          'AST-TRF-01': { x: 590, y: 314 },
          'AST-GEN-01': { x: 704, y: 314 },
        },
        drillDownDefaults: {
          terminal: '11kV Bus / TRF-01',
          tempC: 25.4,
          humidityPct: 40,
          airflowCfm: 720,
          valvePct: 35,
        },
      },
    ],
  },

  'FAC-002': {
    facilityId: 'FAC-002',
    title: 'Building B — North Annex (92,000 sq ft)',
    footprintRect: { x: 42, y: 46, w: 758, h: 336 },
    corridors: [
      { x: 54, y: 204, w: 734, h: 26, label: 'ANNEX SPINE CORRIDOR & UTILITY TRUNK' },
      { x: 424, y: 58, w: 22, h: 146 },
    ],
    shaftways: [
      { x: 424, y: 236, w: 62, h: 134, label: 'CORE SHAFT' },
    ],
    zones: [
      {
        id: 'B-F1-RECEP',
        facilityId: 'FAC-002',
        name: 'Floor 1 Reception & Annex Workspace',
        shortLabel: 'Floor 1 · Reception Zone',
        floorBand: 'Floor 1',
        areaSqFt: 24000,
        baseSharePct: 21,
        hvacWeight: 1.0,
        lightingWeight: 1.25,
        rect: { x: 54, y: 58, w: 364, h: 140 },
        labelPos: { x: 66, y: 77 },
        assetIds: ['FAC2-AHU-01', 'FAC2-ELV-01'],
        assetPins: {
          'FAC2-AHU-01': { x: 162, y: 136 },
          'FAC2-ELV-01': { x: 306, y: 136 },
        },
        drillDownDefaults: {
          terminal: 'FAC2-AHU-01 / VAV-N1',
          tempC: 21.6,
          humidityPct: 46,
          airflowCfm: 920,
          valvePct: 44,
        },
      },
      {
        id: 'B-F2-NORTH',
        facilityId: 'FAC-002',
        name: 'Floor 2 North Annex Engineering Suites',
        shortLabel: 'Floor 2 · North Annex',
        floorBand: 'Floor 2',
        areaSqFt: 26000,
        baseSharePct: 28,
        hvacWeight: 1.3,
        lightingWeight: 1.2,
        rect: { x: 452, y: 58, w: 166, h: 140 },
        labelPos: { x: 462, y: 77 },
        assetIds: ['FAC2-AHU-03'],
        assetPins: {
          'FAC2-AHU-03': { x: 535, y: 136 },
        },
        drillDownDefaults: {
          terminal: 'FAC2-AHU-03 / Zone N2',
          tempC: 23.4,
          humidityPct: 50,
          airflowCfm: 1140,
          valvePct: 68,
        },
      },
      {
        id: 'B-ROOF-CTW',
        facilityId: 'FAC-002',
        name: 'Rooftop North Annex Cooling Tower Deck',
        shortLabel: 'Rooftop · Cell B Tower',
        floorBand: 'Floor 4 & Rooftop',
        areaSqFt: 12000,
        baseSharePct: 16,
        hvacWeight: 1.4,
        lightingWeight: 0.35,
        rect: { x: 626, y: 58, w: 162, h: 140 },
        labelPos: { x: 636, y: 77 },
        assetIds: ['FAC2-CTW-02'],
        assetPins: {
          'FAC2-CTW-02': { x: 707, y: 136 },
        },
        drillDownDefaults: {
          terminal: 'FAC2-CTW-02 / Fan Deck',
          tempC: 30.2,
          humidityPct: 61,
          airflowCfm: 2250,
          valvePct: 82,
        },
      },
      {
        id: 'B-BSM-PLANT',
        facilityId: 'FAC-002',
        name: 'Basement Annex Chiller & Condenser Plant',
        shortLabel: 'Basement · Annex Plant',
        floorBand: 'Basement & Utility',
        areaSqFt: 18000,
        baseSharePct: 23,
        hvacWeight: 1.35,
        lightingWeight: 0.45,
        rect: { x: 54, y: 236, w: 362, h: 134 },
        labelPos: { x: 66, y: 255 },
        assetIds: ['FAC2-CHW-01', 'FAC2-PMP-02'],
        assetPins: {
          'FAC2-CHW-01': { x: 162, y: 314 },
          'FAC2-PMP-02': { x: 304, y: 314 },
        },
        drillDownDefaults: {
          terminal: 'FAC2-CHW-01 / PMP-02',
          tempC: 20.4,
          humidityPct: 47,
          airflowCfm: 1360,
          valvePct: 60,
        },
      },
      {
        id: 'B-UTL-ELEC',
        facilityId: 'FAC-002',
        name: 'Ground Electrical Bay B & North Yard Generator',
        shortLabel: 'Utility · Elec Bay B',
        floorBand: 'Basement & Utility',
        areaSqFt: 12000,
        baseSharePct: 12,
        hvacWeight: 0.55,
        lightingWeight: 0.3,
        rect: { x: 494, y: 236, w: 294, h: 134 },
        labelPos: { x: 506, y: 255 },
        assetIds: ['FAC2-TRF-01', 'FAC2-GEN-01'],
        assetPins: {
          'FAC2-TRF-01': { x: 582, y: 314 },
          'FAC2-GEN-01': { x: 702, y: 314 },
        },
        drillDownDefaults: {
          terminal: 'FAC2-TRF-01 / Yard Gen',
          tempC: 24.8,
          humidityPct: 42,
          airflowCfm: 680,
          valvePct: 32,
        },
      },
    ],
  },

  'FAC-003': {
    facilityId: 'FAC-003',
    title: 'Building C — East Lab (78,000 sq ft)',
    footprintRect: { x: 42, y: 46, w: 758, h: 336 },
    corridors: [
      { x: 54, y: 204, w: 734, h: 26, label: 'CLEANROOM AIRLOCK & LAB PROCESS CORRIDOR' },
    ],
    shaftways: [
      { x: 392, y: 58, w: 62, h: 140, label: 'FREIGHT' },
    ],
    zones: [
      {
        id: 'C-F1-CLEAN',
        facilityId: 'FAC-003',
        name: 'Floor 1 East Lab Cleanroom Suite',
        shortLabel: 'Floor 1 · Cleanroom Lab',
        floorBand: 'Floor 1',
        areaSqFt: 22000,
        baseSharePct: 29,
        hvacWeight: 1.45,
        lightingWeight: 1.25,
        rect: { x: 54, y: 58, w: 330, h: 140 },
        labelPos: { x: 66, y: 77 },
        assetIds: ['FAC3-AHU-LAB1', 'FAC3-ELV-01'],
        assetPins: {
          'FAC3-AHU-LAB1': { x: 158, y: 136 },
          'FAC3-ELV-01': { x: 294, y: 136 },
        },
        drillDownDefaults: {
          terminal: 'AHU-LAB1 / HEPA Supply',
          tempC: 20.8,
          humidityPct: 42,
          airflowCfm: 1540,
          valvePct: 74,
        },
      },
      {
        id: 'C-F2-FUME',
        facilityId: 'FAC-003',
        name: 'Floor 2 Analytical Lab & Fume Hood Suite',
        shortLabel: 'Floor 2 · Fume Hood Lab',
        floorBand: 'Floor 2',
        areaSqFt: 19500,
        baseSharePct: 23,
        hvacWeight: 1.35,
        lightingWeight: 1.15,
        rect: { x: 462, y: 58, w: 162, h: 140 },
        labelPos: { x: 472, y: 77 },
        assetIds: ['FAC3-AHU-LAB2'],
        assetPins: {
          'FAC3-AHU-LAB2': { x: 543, y: 136 },
        },
        drillDownDefaults: {
          terminal: 'AHU-LAB2 / Exhaust Loop',
          tempC: 21.4,
          humidityPct: 44,
          airflowCfm: 1320,
          valvePct: 58,
        },
      },
      {
        id: 'C-ROOF-CTW',
        facilityId: 'FAC-003',
        name: 'Rooftop East Lab Heat Rejection Deck',
        shortLabel: 'Rooftop · Lab Tower',
        floorBand: 'Floor 4 & Rooftop',
        areaSqFt: 10500,
        baseSharePct: 14,
        hvacWeight: 1.2,
        lightingWeight: 0.3,
        rect: { x: 632, y: 58, w: 156, h: 140 },
        labelPos: { x: 642, y: 77 },
        assetIds: ['FAC3-CTW-01'],
        assetPins: {
          'FAC3-CTW-01': { x: 710, y: 136 },
        },
        drillDownDefaults: {
          terminal: 'FAC3-CTW-01 / Roof Deck',
          tempC: 27.6,
          humidityPct: 55,
          airflowCfm: 1980,
          valvePct: 62,
        },
      },
      {
        id: 'C-BSM-CORE',
        facilityId: 'FAC-003',
        name: 'Basement Lab Utility Core & Process Chiller',
        shortLabel: 'Basement · Lab Utility Core',
        floorBand: 'Basement & Utility',
        areaSqFt: 15500,
        baseSharePct: 22,
        hvacWeight: 1.4,
        lightingWeight: 0.4,
        rect: { x: 54, y: 236, w: 394, h: 134 },
        labelPos: { x: 66, y: 255 },
        assetIds: ['FAC3-PMP-01', 'FAC3-CHW-01'],
        assetPins: {
          'FAC3-PMP-01': { x: 174, y: 314 },
          'FAC3-CHW-01': { x: 322, y: 314 },
        },
        drillDownDefaults: {
          terminal: 'FAC3-CHW-01 / Process Pump',
          tempC: 19.6,
          humidityPct: 45,
          airflowCfm: 1260,
          valvePct: 69,
        },
      },
      {
        id: 'C-UTL-SUB',
        facilityId: 'FAC-003',
        name: 'Substation Bay C & East Yard UPS Diesel Pad',
        shortLabel: 'Utility · Sub C & UPS',
        floorBand: 'Basement & Utility',
        areaSqFt: 10500,
        baseSharePct: 12,
        hvacWeight: 0.5,
        lightingWeight: 0.3,
        rect: { x: 456, y: 236, w: 332, h: 134 },
        labelPos: { x: 468, y: 255 },
        assetIds: ['FAC3-TRF-01', 'FAC3-GEN-01'],
        assetPins: {
          'FAC3-TRF-01': { x: 554, y: 314 },
          'FAC3-GEN-01': { x: 690, y: 314 },
        },
        drillDownDefaults: {
          terminal: 'FAC3-TRF-01 / UPS Diesel',
          tempC: 24.5,
          humidityPct: 41,
          airflowCfm: 640,
          valvePct: 30,
        },
      },
    ],
  },
};
