import type { ExternalDemographicEstimate, GeographicEntity } from './types.ts';

/**
 * Flexible International Geographic Hierarchy:
 * Continent -> Country -> Admin1 (State/Province/Region) -> City/LGA/Locality
 * ISO Numeric codes match `world-atlas/countries-110m.json` feature.id directly.
 */
export const GEO_ENTITIES: GeographicEntity[] = [
  // Continents
  { id: 'cont_af', parentId: null, level: 'continent', localLevelLabel: 'Continent', name: 'Africa', lon: 18, lat: 4 },
  { id: 'cont_eu', parentId: null, level: 'continent', localLevelLabel: 'Continent', name: 'Europe', lon: 14, lat: 50 },
  { id: 'cont_na', parentId: null, level: 'continent', localLevelLabel: 'Continent', name: 'North America', lon: -98, lat: 42 },
  { id: 'cont_sa', parentId: null, level: 'continent', localLevelLabel: 'Continent', name: 'South America', lon: -58, lat: -15 },
  { id: 'cont_as', parentId: null, level: 'continent', localLevelLabel: 'Continent', name: 'Asia', lon: 88, lat: 30 },

  // Countries (with Natural Earth ISO-N3 numeric codes)
  { id: 'ctry_ng', parentId: 'cont_af', level: 'country', localLevelLabel: 'Country', isoAlpha2: 'NG', isoNumeric: '566', name: 'Nigeria', lon: 8.675, lat: 9.082 },
  { id: 'ctry_gh', parentId: 'cont_af', level: 'country', localLevelLabel: 'Country', isoAlpha2: 'GH', isoNumeric: '288', name: 'Ghana', lon: -1.023, lat: 7.946 },
  { id: 'ctry_ke', parentId: 'cont_af', level: 'country', localLevelLabel: 'Country', isoAlpha2: 'KE', isoNumeric: '404', name: 'Kenya', lon: 37.906, lat: -0.023 },
  { id: 'ctry_za', parentId: 'cont_af', level: 'country', localLevelLabel: 'Country', isoAlpha2: 'ZA', isoNumeric: '710', name: 'South Africa', lon: 22.937, lat: -30.559 },
  { id: 'ctry_eg', parentId: 'cont_af', level: 'country', localLevelLabel: 'Country', isoAlpha2: 'EG', isoNumeric: '818', name: 'Egypt', lon: 30.802, lat: 26.82 },
  { id: 'ctry_gb', parentId: 'cont_eu', level: 'country', localLevelLabel: 'Country', isoAlpha2: 'GB', isoNumeric: '826', name: 'United Kingdom', lon: -3.436, lat: 55.378 },
  { id: 'ctry_de', parentId: 'cont_eu', level: 'country', localLevelLabel: 'Country', isoAlpha2: 'DE', isoNumeric: '276', name: 'Germany', lon: 10.451, lat: 51.165 },
  { id: 'ctry_fr', parentId: 'cont_eu', level: 'country', localLevelLabel: 'Country', isoAlpha2: 'FR', isoNumeric: '250', name: 'France', lon: 2.213, lat: 46.227 },
  { id: 'ctry_us', parentId: 'cont_na', level: 'country', localLevelLabel: 'Country', isoAlpha2: 'US', isoNumeric: '840', name: 'United States', lon: -95.713, lat: 37.09 },
  { id: 'ctry_ca', parentId: 'cont_na', level: 'country', localLevelLabel: 'Country', isoAlpha2: 'CA', isoNumeric: '124', name: 'Canada', lon: -106.347, lat: 56.13 },
  { id: 'ctry_br', parentId: 'cont_sa', level: 'country', localLevelLabel: 'Country', isoAlpha2: 'BR', isoNumeric: '076', name: 'Brazil', lon: -51.925, lat: -14.235 },
  { id: 'ctry_in', parentId: 'cont_as', level: 'country', localLevelLabel: 'Country', isoAlpha2: 'IN', isoNumeric: '356', name: 'India', lon: 78.962, lat: 20.593 },

  // Nigeria States (Admin1)
  { id: 'ng_la', parentId: 'ctry_ng', level: 'admin1', localLevelLabel: 'State', name: 'Lagos', lon: 3.379, lat: 6.524 },
  { id: 'ng_de', parentId: 'ctry_ng', level: 'admin1', localLevelLabel: 'State', name: 'Delta', lon: 5.89, lat: 5.704 },
  { id: 'ng_fc', parentId: 'ctry_ng', level: 'admin1', localLevelLabel: 'Federal Territory', name: 'Abuja (FCT)', lon: 7.495, lat: 9.057 },
  { id: 'ng_ri', parentId: 'ctry_ng', level: 'admin1', localLevelLabel: 'State', name: 'Rivers', lon: 6.911, lat: 4.839 },
  { id: 'ng_kn', parentId: 'ctry_ng', level: 'admin1', localLevelLabel: 'State', name: 'Kano', lon: 8.517, lat: 12.0 },
  { id: 'ng_oy', parentId: 'ctry_ng', level: 'admin1', localLevelLabel: 'State', name: 'Oyo', lon: 3.947, lat: 7.377 },
  { id: 'ng_og', parentId: 'ctry_ng', level: 'admin1', localLevelLabel: 'State', name: 'Ogun', lon: 3.348, lat: 7.16 },

  // Nigeria LGAs / Cities
  { id: 'city_lagos_ikeja', parentId: 'ng_la', level: 'city', localLevelLabel: 'LGA', name: 'Ikeja', lon: 3.348, lat: 6.601 },
  { id: 'city_lagos_lekki', parentId: 'ng_la', level: 'city', localLevelLabel: 'LGA', name: 'Eti-Osa (Lekki)', lon: 3.474, lat: 6.447 },
  { id: 'city_lagos_yaba', parentId: 'ng_la', level: 'city', localLevelLabel: 'LGA', name: 'Yaba / Mainland', lon: 3.377, lat: 6.509 },
  { id: 'city_delta_warri', parentId: 'ng_de', level: 'city', localLevelLabel: 'LGA', name: 'Warri South', lon: 5.75, lat: 5.516 },
  { id: 'city_delta_asaba', parentId: 'ng_de', level: 'city', localLevelLabel: 'LGA', name: 'Oshimili South (Asaba)', lon: 6.727, lat: 6.198 },
  { id: 'city_delta_ughelli', parentId: 'ng_de', level: 'city', localLevelLabel: 'LGA', name: 'Ughelli North', lon: 6.0, lat: 5.489 },
  { id: 'city_abuja_wuse', parentId: 'ng_fc', level: 'city', localLevelLabel: 'Area Council', name: 'Abuja Municipal (Wuse)', lon: 7.466, lat: 9.076 },
  { id: 'city_rivers_ph', parentId: 'ng_ri', level: 'city', localLevelLabel: 'LGA', name: 'Port Harcourt', lon: 7.049, lat: 4.815 },
  { id: 'city_kano_city', parentId: 'ng_kn', level: 'city', localLevelLabel: 'LGA', name: 'Kano Municipal', lon: 8.516, lat: 11.996 },
  { id: 'city_oyo_ibadan', parentId: 'ng_oy', level: 'city', localLevelLabel: 'LGA', name: 'Ibadan North', lon: 3.896, lat: 7.402 },
  { id: 'city_ogun_abeokuta', parentId: 'ng_og', level: 'city', localLevelLabel: 'LGA', name: 'Abeokuta South', lon: 3.347, lat: 7.155 },

  // Ghana Regions & Cities
  { id: 'gh_aa', parentId: 'ctry_gh', level: 'admin1', localLevelLabel: 'Region', name: 'Greater Accra', lon: -0.187, lat: 5.603 },
  { id: 'gh_ah', parentId: 'ctry_gh', level: 'admin1', localLevelLabel: 'Region', name: 'Ashanti', lon: -1.624, lat: 6.688 },
  { id: 'city_accra', parentId: 'gh_aa', level: 'city', localLevelLabel: 'Metro District', name: 'Accra', lon: -0.187, lat: 5.603 },
  { id: 'city_kumasi', parentId: 'gh_ah', level: 'city', localLevelLabel: 'Metro District', name: 'Kumasi', lon: -1.624, lat: 6.688 },

  // Kenya Counties & Cities
  { id: 'ke_nb', parentId: 'ctry_ke', level: 'admin1', localLevelLabel: 'County', name: 'Nairobi County', lon: 36.821, lat: -1.292 },
  { id: 'ke_mb', parentId: 'ctry_ke', level: 'admin1', localLevelLabel: 'County', name: 'Mombasa County', lon: 39.668, lat: -4.043 },
  { id: 'city_nairobi', parentId: 'ke_nb', level: 'city', localLevelLabel: 'City', name: 'Nairobi', lon: 36.821, lat: -1.292 },
  { id: 'city_mombasa', parentId: 'ke_mb', level: 'city', localLevelLabel: 'City', name: 'Mombasa', lon: 39.668, lat: -4.043 },

  // South Africa Provinces & Cities
  { id: 'za_gp', parentId: 'ctry_za', level: 'admin1', localLevelLabel: 'Province', name: 'Gauteng', lon: 28.047, lat: -26.204 },
  { id: 'za_wc', parentId: 'ctry_za', level: 'admin1', localLevelLabel: 'Province', name: 'Western Cape', lon: 18.424, lat: -33.924 },
  { id: 'city_jhb', parentId: 'za_gp', level: 'city', localLevelLabel: 'Metro', name: 'Johannesburg', lon: 28.047, lat: -26.204 },
  { id: 'city_cpt', parentId: 'za_wc', level: 'city', localLevelLabel: 'Metro', name: 'Cape Town', lon: 18.424, lat: -33.924 },

  // Egypt
  { id: 'eg_c', parentId: 'ctry_eg', level: 'admin1', localLevelLabel: 'Governorate', name: 'Cairo Governorate', lon: 31.235, lat: 30.044 },
  { id: 'city_cairo', parentId: 'eg_c', level: 'city', localLevelLabel: 'City', name: 'Cairo', lon: 31.235, lat: 30.044 },

  // United Kingdom
  { id: 'gb_ldn', parentId: 'ctry_gb', level: 'admin1', localLevelLabel: 'Region', name: 'Greater London', lon: -0.127, lat: 51.507 },
  { id: 'gb_nw', parentId: 'ctry_gb', level: 'admin1', localLevelLabel: 'Region', name: 'North West England', lon: -2.242, lat: 53.48 },
  { id: 'city_london', parentId: 'gb_ldn', level: 'city', localLevelLabel: 'City', name: 'London', lon: -0.127, lat: 51.507 },
  { id: 'city_manchester', parentId: 'gb_nw', level: 'city', localLevelLabel: 'City', name: 'Manchester', lon: -2.242, lat: 53.48 },

  // Germany
  { id: 'de_be', parentId: 'ctry_de', level: 'admin1', localLevelLabel: 'State (Land)', name: 'Berlin', lon: 13.405, lat: 52.52 },
  { id: 'de_by', parentId: 'ctry_de', level: 'admin1', localLevelLabel: 'State (Land)', name: 'Bavaria', lon: 11.582, lat: 48.135 },
  { id: 'city_berlin', parentId: 'de_be', level: 'city', localLevelLabel: 'City', name: 'Berlin', lon: 13.405, lat: 52.52 },
  { id: 'city_munich', parentId: 'de_by', level: 'city', localLevelLabel: 'City', name: 'Munich', lon: 11.582, lat: 48.135 },

  // France
  { id: 'fr_idf', parentId: 'ctry_fr', level: 'admin1', localLevelLabel: 'Région', name: 'Île-de-France', lon: 2.352, lat: 48.856 },
  { id: 'city_paris', parentId: 'fr_idf', level: 'city', localLevelLabel: 'City', name: 'Paris', lon: 2.352, lat: 48.856 },

  // United States
  { id: 'us_ca', parentId: 'ctry_us', level: 'admin1', localLevelLabel: 'State', name: 'California', lon: -119.417, lat: 36.778 },
  { id: 'us_ny', parentId: 'ctry_us', level: 'admin1', localLevelLabel: 'State', name: 'New York', lon: -74.006, lat: 40.712 },
  { id: 'us_tx', parentId: 'ctry_us', level: 'admin1', localLevelLabel: 'State', name: 'Texas', lon: -96.797, lat: 32.776 },
  { id: 'city_la', parentId: 'us_ca', level: 'city', localLevelLabel: 'City', name: 'Los Angeles', lon: -118.243, lat: 34.052 },
  { id: 'city_nyc', parentId: 'us_ny', level: 'city', localLevelLabel: 'City', name: 'New York City', lon: -74.006, lat: 40.712 },
  { id: 'city_austin', parentId: 'us_tx', level: 'city', localLevelLabel: 'City', name: 'Austin', lon: -97.743, lat: 30.267 },

  // Canada
  { id: 'ca_on', parentId: 'ctry_ca', level: 'admin1', localLevelLabel: 'Province', name: 'Ontario', lon: -79.383, lat: 43.653 },
  { id: 'city_toronto', parentId: 'ca_on', level: 'city', localLevelLabel: 'City', name: 'Toronto', lon: -79.383, lat: 43.653 },

  // Brazil
  { id: 'br_sp', parentId: 'ctry_br', level: 'admin1', localLevelLabel: 'State', name: 'São Paulo', lon: -46.633, lat: -23.55 },
  { id: 'city_saopaulo', parentId: 'br_sp', level: 'city', localLevelLabel: 'Municipality', name: 'São Paulo', lon: -46.633, lat: -23.55 },

  // India
  { id: 'in_mh', parentId: 'ctry_in', level: 'admin1', localLevelLabel: 'State', name: 'Maharashtra', lon: 72.877, lat: 19.076 },
  { id: 'in_ka', parentId: 'ctry_in', level: 'admin1', localLevelLabel: 'State', name: 'Karnataka', lon: 77.594, lat: 12.971 },
  { id: 'city_mumbai', parentId: 'in_mh', level: 'city', localLevelLabel: 'City', name: 'Mumbai', lon: 72.877, lat: 19.076 },
  { id: 'city_bengaluru', parentId: 'in_ka', level: 'city', localLevelLabel: 'City', name: 'Bengaluru', lon: 77.594, lat: 12.971 },
];

/**
 * STRICTLY SEPARATED External Demographic Estimates.
 * Source metadata is always returned alongside numbers so admins never confuse
 * macro population estimates with first-party registered platform users.
 */
const BASE_SOURCE = 'UN WPP / World Bank Macro Reference';
const BASE_VINTAGE = '2024 Release (bundled reference)';

export const EXTERNAL_DEMOGRAPHICS: Record<string, ExternalDemographicEstimate> = {
  // Countries
  ctry_ng: { geoId: 'ctry_ng', estimatedPopulation: 229152000, addressableAdultPopulation: 118500000, medianAge: 18.6, urbanSharePct: 54.3, internetPenetrationPct: 45.5, sourceName: BASE_SOURCE, sourceVintage: BASE_VINTAGE, confidenceLevel: 'medium', coverageNote: 'National estimate; sub-national projections vary by census vintage.', isReferenceEstimate: true },
  ctry_gh: { geoId: 'ctry_gh', estimatedPopulation: 34427000, addressableAdultPopulation: 19600000, medianAge: 21.4, urbanSharePct: 59.2, internetPenetrationPct: 68.2, sourceName: BASE_SOURCE, sourceVintage: BASE_VINTAGE, confidenceLevel: 'medium', coverageNote: 'GSS 2021 census adjusted to 2024 UN projection.', isReferenceEstimate: true },
  ctry_ke: { geoId: 'ctry_ke', estimatedPopulation: 56433000, addressableAdultPopulation: 30100000, medianAge: 20.1, urbanSharePct: 30.1, internetPenetrationPct: 41.0, sourceName: BASE_SOURCE, sourceVintage: BASE_VINTAGE, confidenceLevel: 'medium', coverageNote: 'KNBS baseline adjusted to 2024 estimate.', isReferenceEstimate: true },
  ctry_za: { geoId: 'ctry_za', estimatedPopulation: 64007000, addressableAdultPopulation: 42300000, medianAge: 28.0, urbanSharePct: 68.8, internetPenetrationPct: 74.7, sourceName: BASE_SOURCE, sourceVintage: BASE_VINTAGE, confidenceLevel: 'high', coverageNote: 'Stats SA mid-year estimate alignment.', isReferenceEstimate: true },
  ctry_eg: { geoId: 'ctry_eg', estimatedPopulation: 116538000, addressableAdultPopulation: 71800000, medianAge: 24.5, urbanSharePct: 43.1, internetPenetrationPct: 72.2, sourceName: BASE_SOURCE, sourceVintage: BASE_VINTAGE, confidenceLevel: 'high', coverageNote: 'National projection.', isReferenceEstimate: true },
  ctry_gb: { geoId: 'ctry_gb', estimatedPopulation: 69138000, addressableAdultPopulation: 54900000, medianAge: 40.7, urbanSharePct: 84.9, internetPenetrationPct: 96.3, sourceName: BASE_SOURCE, sourceVintage: BASE_VINTAGE, confidenceLevel: 'high', coverageNote: 'ONS census-aligned estimate.', isReferenceEstimate: true },
  ctry_de: { geoId: 'ctry_de', estimatedPopulation: 84552000, addressableAdultPopulation: 70200000, medianAge: 45.8, urbanSharePct: 77.8, internetPenetrationPct: 94.1, sourceName: BASE_SOURCE, sourceVintage: BASE_VINTAGE, confidenceLevel: 'high', coverageNote: 'Destatis / Eurostat reference.', isReferenceEstimate: true },
  ctry_fr: { geoId: 'ctry_fr', estimatedPopulation: 66549000, addressableAdultPopulation: 52800000, medianAge: 42.3, urbanSharePct: 81.8, internetPenetrationPct: 92.6, sourceName: BASE_SOURCE, sourceVintage: BASE_VINTAGE, confidenceLevel: 'high', coverageNote: 'INSEE reference.', isReferenceEstimate: true },
  ctry_us: { geoId: 'ctry_us', estimatedPopulation: 345427000, addressableAdultPopulation: 267800000, medianAge: 38.9, urbanSharePct: 83.3, internetPenetrationPct: 97.1, sourceName: BASE_SOURCE, sourceVintage: BASE_VINTAGE, confidenceLevel: 'high', coverageNote: 'US Census ACS-aligned reference.', isReferenceEstimate: true },
  ctry_ca: { geoId: 'ctry_ca', estimatedPopulation: 40100000, addressableAdultPopulation: 32500000, medianAge: 40.8, urbanSharePct: 81.9, internetPenetrationPct: 95.8, sourceName: BASE_SOURCE, sourceVintage: BASE_VINTAGE, confidenceLevel: 'high', coverageNote: 'StatCan reference.', isReferenceEstimate: true },
  ctry_br: { geoId: 'ctry_br', estimatedPopulation: 211999000, addressableAdultPopulation: 162400000, medianAge: 34.8, urbanSharePct: 87.8, internetPenetrationPct: 86.6, sourceName: BASE_SOURCE, sourceVintage: BASE_VINTAGE, confidenceLevel: 'high', coverageNote: 'IBGE 2022 census adjusted.', isReferenceEstimate: true },
  ctry_in: { geoId: 'ctry_in', estimatedPopulation: 1450936000, addressableAdultPopulation: 992000000, medianAge: 28.4, urbanSharePct: 36.9, internetPenetrationPct: 52.4, sourceName: BASE_SOURCE, sourceVintage: BASE_VINTAGE, confidenceLevel: 'medium', coverageNote: 'UN WPP national projection.', isReferenceEstimate: true },

  // Nigeria States (clearly marked sub-national estimates)
  ng_la: { geoId: 'ng_la', estimatedPopulation: 16536000, addressableAdultPopulation: 10900000, medianAge: 24.1, urbanSharePct: 95.0, internetPenetrationPct: 71.0, sourceName: 'LBS / NPC Projection', sourceVintage: '2024 Reference', confidenceLevel: 'medium', coverageNote: 'Sub-national metropolitan estimate.', isReferenceEstimate: true },
  ng_de: { geoId: 'ng_de', estimatedPopulation: 6600000, addressableAdultPopulation: 3650000, medianAge: 20.5, urbanSharePct: 54.0, internetPenetrationPct: 52.0, sourceName: 'NPC Projection', sourceVintage: '2024 Reference', confidenceLevel: 'medium', coverageNote: 'Sub-national state projection.', isReferenceEstimate: true },
  ng_fc: { geoId: 'ng_fc', estimatedPopulation: 4026000, addressableAdultPopulation: 2560000, medianAge: 23.0, urbanSharePct: 82.0, internetPenetrationPct: 68.5, sourceName: 'NPC Projection', sourceVintage: '2024 Reference', confidenceLevel: 'medium', coverageNote: 'FCT metro projection.', isReferenceEstimate: true },
  ng_ri: { geoId: 'ng_ri', estimatedPopulation: 8300000, addressableAdultPopulation: 4820000, medianAge: 21.4, urbanSharePct: 61.0, internetPenetrationPct: 56.0, sourceName: 'NPC Projection', sourceVintage: '2024 Reference', confidenceLevel: 'medium', coverageNote: 'State projection.', isReferenceEstimate: true },
  ng_kn: { geoId: 'ng_kn', estimatedPopulation: 16250000, addressableAdultPopulation: 7900000, medianAge: 17.5, urbanSharePct: 39.0, internetPenetrationPct: 34.0, sourceName: 'NPC Projection', sourceVintage: '2024 Reference', confidenceLevel: 'medium', coverageNote: 'State projection.', isReferenceEstimate: true },
  ng_oy: { geoId: 'ng_oy', estimatedPopulation: 8740000, addressableAdultPopulation: 4920000, medianAge: 20.9, urbanSharePct: 64.0, internetPenetrationPct: 49.0, sourceName: 'NPC Projection', sourceVintage: '2024 Reference', confidenceLevel: 'medium', coverageNote: 'State projection.', isReferenceEstimate: true },
  ng_og: { geoId: 'ng_og', estimatedPopulation: 6445000, addressableAdultPopulation: 3780000, medianAge: 21.8, urbanSharePct: 58.0, internetPenetrationPct: 54.0, sourceName: 'NPC Projection', sourceVintage: '2024 Reference', confidenceLevel: 'medium', coverageNote: 'State projection.', isReferenceEstimate: true },

  // Key International Admin1
  gh_aa: { geoId: 'gh_aa', estimatedPopulation: 5650000, addressableAdultPopulation: 3700000, medianAge: 24.4, urbanSharePct: 91.0, internetPenetrationPct: 79.0, sourceName: 'GSS Regional Projection', sourceVintage: '2024 Reference', confidenceLevel: 'medium', coverageNote: 'Regional estimate.', isReferenceEstimate: true },
  gh_ah: { geoId: 'gh_ah', estimatedPopulation: 5600000, addressableAdultPopulation: 3250000, medianAge: 22.0, urbanSharePct: 62.0, internetPenetrationPct: 64.0, sourceName: 'GSS Regional Projection', sourceVintage: '2024 Reference', confidenceLevel: 'medium', coverageNote: 'Regional estimate.', isReferenceEstimate: true },
  ke_nb: { geoId: 'ke_nb', estimatedPopulation: 5545000, addressableAdultPopulation: 3650000, medianAge: 24.2, urbanSharePct: 99.0, internetPenetrationPct: 74.0, sourceName: 'KNBS County Projection', sourceVintage: '2024 Reference', confidenceLevel: 'medium', coverageNote: 'Metro county estimate.', isReferenceEstimate: true },
  ke_mb: { geoId: 'ke_mb', estimatedPopulation: 1380000, addressableAdultPopulation: 860000, medianAge: 23.1, urbanSharePct: 96.0, internetPenetrationPct: 61.0, sourceName: 'KNBS County Projection', sourceVintage: '2024 Reference', confidenceLevel: 'medium', coverageNote: 'Coastal county estimate.', isReferenceEstimate: true },
  za_gp: { geoId: 'za_gp', estimatedPopulation: 16098000, addressableAdultPopulation: 11800000, medianAge: 29.5, urbanSharePct: 97.0, internetPenetrationPct: 83.0, sourceName: 'Stats SA Projection', sourceVintage: '2024 Reference', confidenceLevel: 'high', coverageNote: 'Provincial estimate.', isReferenceEstimate: true },
  za_wc: { geoId: 'za_wc', estimatedPopulation: 7433000, addressableAdultPopulation: 5450000, medianAge: 30.8, urbanSharePct: 95.0, internetPenetrationPct: 84.5, sourceName: 'Stats SA Projection', sourceVintage: '2024 Reference', confidenceLevel: 'high', coverageNote: 'Provincial estimate.', isReferenceEstimate: true },
  gb_ldn: { geoId: 'gb_ldn', estimatedPopulation: 9002000, addressableAdultPopulation: 7150000, medianAge: 35.8, urbanSharePct: 100.0, internetPenetrationPct: 97.5, sourceName: 'ONS Regional Projection', sourceVintage: '2024 Reference', confidenceLevel: 'high', coverageNote: 'Greater London estimate.', isReferenceEstimate: true },
  gb_nw: { geoId: 'gb_nw', estimatedPopulation: 7518000, addressableAdultPopulation: 5980000, medianAge: 40.3, urbanSharePct: 85.0, internetPenetrationPct: 95.0, sourceName: 'ONS Regional Projection', sourceVintage: '2024 Reference', confidenceLevel: 'high', coverageNote: 'North West estimate.', isReferenceEstimate: true },
  de_be: { geoId: 'de_be', estimatedPopulation: 3782000, addressableAdultPopulation: 3180000, medianAge: 42.1, urbanSharePct: 100.0, internetPenetrationPct: 96.0, sourceName: 'Destatis Reference', sourceVintage: '2024 Reference', confidenceLevel: 'high', coverageNote: 'City-state estimate.', isReferenceEstimate: true },
  de_by: { geoId: 'de_by', estimatedPopulation: 13435000, addressableAdultPopulation: 11200000, medianAge: 44.3, urbanSharePct: 74.0, internetPenetrationPct: 95.0, sourceName: 'Destatis Reference', sourceVintage: '2024 Reference', confidenceLevel: 'high', coverageNote: 'State estimate.', isReferenceEstimate: true },
  us_ca: { geoId: 'us_ca', estimatedPopulation: 38965000, addressableAdultPopulation: 30600000, medianAge: 37.9, urbanSharePct: 94.2, internetPenetrationPct: 97.4, sourceName: 'US Census ACS', sourceVintage: '2024 Reference', confidenceLevel: 'high', coverageNote: 'State estimate.', isReferenceEstimate: true },
  us_ny: { geoId: 'us_ny', estimatedPopulation: 19571000, addressableAdultPopulation: 15650000, medianAge: 39.8, urbanSharePct: 87.9, internetPenetrationPct: 96.8, sourceName: 'US Census ACS', sourceVintage: '2024 Reference', confidenceLevel: 'high', coverageNote: 'State estimate.', isReferenceEstimate: true },
  us_tx: { geoId: 'us_tx', estimatedPopulation: 30503000, addressableAdultPopulation: 22900000, medianAge: 35.6, urbanSharePct: 83.7, internetPenetrationPct: 96.1, sourceName: 'US Census ACS', sourceVintage: '2024 Reference', confidenceLevel: 'high', coverageNote: 'State estimate.', isReferenceEstimate: true },
  ca_on: { geoId: 'ca_on', estimatedPopulation: 15997000, addressableAdultPopulation: 13050000, medianAge: 40.4, urbanSharePct: 86.0, internetPenetrationPct: 96.5, sourceName: 'StatCan Projection', sourceVintage: '2024 Reference', confidenceLevel: 'high', coverageNote: 'Province estimate.', isReferenceEstimate: true },
  br_sp: { geoId: 'br_sp', estimatedPopulation: 44411000, addressableAdultPopulation: 34800000, medianAge: 36.2, urbanSharePct: 96.4, internetPenetrationPct: 90.2, sourceName: 'IBGE Projection', sourceVintage: '2024 Reference', confidenceLevel: 'high', coverageNote: 'State estimate.', isReferenceEstimate: true },
  in_mh: { geoId: 'in_mh', estimatedPopulation: 127684000, addressableAdultPopulation: 91200000, medianAge: 31.1, urbanSharePct: 48.0, internetPenetrationPct: 62.0, sourceName: 'Census India Projection', sourceVintage: '2024 Reference', confidenceLevel: 'medium', coverageNote: 'State estimate.', isReferenceEstimate: true },
  in_ka: { geoId: 'in_ka', estimatedPopulation: 68128000, addressableAdultPopulation: 49300000, medianAge: 30.2, urbanSharePct: 43.0, internetPenetrationPct: 59.0, sourceName: 'Census India Projection', sourceVintage: '2024 Reference', confidenceLevel: 'medium', coverageNote: 'State estimate.', isReferenceEstimate: true },
  eg_c: { geoId: 'eg_c', estimatedPopulation: 10250000, addressableAdultPopulation: 7100000, medianAge: 27.1, urbanSharePct: 100.0, internetPenetrationPct: 82.0, sourceName: 'CAPMAS Estimate', sourceVintage: '2024 Reference', confidenceLevel: 'medium', coverageNote: 'Governorate estimate.', isReferenceEstimate: true },
  fr_idf: { geoId: 'fr_idf', estimatedPopulation: 12420000, addressableAdultPopulation: 9850000, medianAge: 38.7, urbanSharePct: 96.0, internetPenetrationPct: 95.8, sourceName: 'INSEE Projection', sourceVintage: '2024 Reference', confidenceLevel: 'high', coverageNote: 'Region estimate.', isReferenceEstimate: true },
};

export const GEO_BY_ID = new Map<string, GeographicEntity>(GEO_ENTITIES.map((g) => [g.id, g]));
export const COUNTRIES = GEO_ENTITIES.filter((g) => g.level === 'country');
export const COUNTRY_BY_ISO_NUM = new Map<string, GeographicEntity>(
  COUNTRIES.filter((c) => c.isoNumeric).map((c) => [c.isoNumeric!, c])
);

export function getChildGeoEntities(parentId: string): GeographicEntity[] {
  return GEO_ENTITIES.filter((g) => g.parentId === parentId);
}

export function getGeoBreadcrumb(geoId: string): GeographicEntity[] {
  const trail: GeographicEntity[] = [];
  let cur = GEO_BY_ID.get(geoId);
  while (cur) {
    trail.unshift(cur);
    cur = cur.parentId ? GEO_BY_ID.get(cur.parentId) : undefined;
  }
  return trail;
}

export const INTEREST_TAXONOMY = [
  'Technology',
  'Fintech',
  'Fashion',
  'Entertainment',
  'Sports',
  'Travel',
  'Education',
  'Health & Wellness',
  'Food & Dining',
  'Entrepreneurship',
  'Music',
  'Gaming',
] as const;

export const DISPOSABLE_EMAIL_DOMAINS = new Set([
  'mailinator.com',
  'tempmail.com',
  '10minutemail.com',
  'guerrillamail.com',
  'yopmail.com',
  'throwaway.email',
  'sharklasers.com',
  'getnada.com',
]);
