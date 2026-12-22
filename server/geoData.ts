import type { ExternalDemographicEstimate, GeographicEntity, PlatformDatabase } from './types.ts';

/**
 * Structured 5-Level International Geographic Hierarchy:
 * Continent -> Country -> Admin1 (State/Province/Region/County) -> City / LGA / Local Government -> Locality (Ward/Community/District)
 */
export const GEO_ENTITIES: GeographicEntity[] = [
  // Continents
  { id: 'cont_af', parentId: null, level: 'continent', localLevelLabel: 'Continent', name: 'Africa', lon: 18, lat: 4 },
  { id: 'cont_eu', parentId: null, level: 'continent', localLevelLabel: 'Continent', name: 'Europe', lon: 14, lat: 50 },
  { id: 'cont_na', parentId: null, level: 'continent', localLevelLabel: 'Continent', name: 'North America', lon: -98, lat: 42 },
  { id: 'cont_sa', parentId: null, level: 'continent', localLevelLabel: 'Continent', name: 'South America', lon: -58, lat: -15 },
  { id: 'cont_as', parentId: null, level: 'continent', localLevelLabel: 'Continent', name: 'Asia', lon: 88, lat: 30 },

  // Countries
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

  // Nigeria LGAs / Area Councils
  { id: 'city_lagos_ikeja', parentId: 'ng_la', level: 'city', localLevelLabel: 'LGA', name: 'Ikeja', lon: 3.348, lat: 6.601 },
  { id: 'city_lagos_lekki', parentId: 'ng_la', level: 'city', localLevelLabel: 'LGA', name: 'Eti-Osa (Lekki)', lon: 3.474, lat: 6.447 },
  { id: 'city_lagos_yaba', parentId: 'ng_la', level: 'city', localLevelLabel: 'LGA', name: 'Yaba / Mainland', lon: 3.377, lat: 6.509 },
  { id: 'city_lagos_surulere', parentId: 'ng_la', level: 'city', localLevelLabel: 'LGA', name: 'Surulere', lon: 3.356, lat: 6.498 },
  { id: 'city_lagos_alimosho', parentId: 'ng_la', level: 'city', localLevelLabel: 'LGA', name: 'Alimosho', lon: 3.257, lat: 6.616 },
  { id: 'city_lagos_ikorodu', parentId: 'ng_la', level: 'city', localLevelLabel: 'LGA', name: 'Ikorodu', lon: 3.51, lat: 6.619 },
  { id: 'city_lagos_kosofe', parentId: 'ng_la', level: 'city', localLevelLabel: 'LGA', name: 'Kosofe', lon: 3.395, lat: 6.582 },
  { id: 'city_delta_warri', parentId: 'ng_de', level: 'city', localLevelLabel: 'LGA', name: 'Warri South', lon: 5.75, lat: 5.516 },
  { id: 'city_delta_asaba', parentId: 'ng_de', level: 'city', localLevelLabel: 'LGA', name: 'Oshimili South (Asaba)', lon: 6.727, lat: 6.198 },
  { id: 'city_delta_ughelli', parentId: 'ng_de', level: 'city', localLevelLabel: 'LGA', name: 'Ughelli North', lon: 6.0, lat: 5.489 },
  { id: 'city_delta_uvwie', parentId: 'ng_de', level: 'city', localLevelLabel: 'LGA', name: 'Uvwie (Effurun)', lon: 5.784, lat: 5.559 },
  { id: 'city_delta_ethiope', parentId: 'ng_de', level: 'city', localLevelLabel: 'LGA', name: 'Ethiope West (Oghara)', lon: 5.667, lat: 5.932 },
  { id: 'city_abuja_wuse', parentId: 'ng_fc', level: 'city', localLevelLabel: 'Area Council', name: 'Abuja Municipal (Wuse)', lon: 7.466, lat: 9.076 },
  { id: 'city_abuja_bwari', parentId: 'ng_fc', level: 'city', localLevelLabel: 'Area Council', name: 'Bwari', lon: 7.38, lat: 9.28 },
  { id: 'city_abuja_gwagwalada', parentId: 'ng_fc', level: 'city', localLevelLabel: 'Area Council', name: 'Gwagwalada', lon: 7.081, lat: 8.943 },
  { id: 'city_rivers_ph', parentId: 'ng_ri', level: 'city', localLevelLabel: 'LGA', name: 'Port Harcourt', lon: 7.049, lat: 4.815 },
  { id: 'city_rivers_obio', parentId: 'ng_ri', level: 'city', localLevelLabel: 'LGA', name: 'Obio/Akpor', lon: 6.989, lat: 4.862 },
  { id: 'city_kano_city', parentId: 'ng_kn', level: 'city', localLevelLabel: 'LGA', name: 'Kano Municipal', lon: 8.516, lat: 11.996 },
  { id: 'city_kano_nassarawa', parentId: 'ng_kn', level: 'city', localLevelLabel: 'LGA', name: 'Nassarawa (Kano)', lon: 8.567, lat: 12.002 },
  { id: 'city_oyo_ibadan', parentId: 'ng_oy', level: 'city', localLevelLabel: 'LGA', name: 'Ibadan North', lon: 3.896, lat: 7.402 },
  { id: 'city_oyo_ibadan_sw', parentId: 'ng_oy', level: 'city', localLevelLabel: 'LGA', name: 'Ibadan South-West', lon: 3.861, lat: 7.367 },
  { id: 'city_ogun_abeokuta', parentId: 'ng_og', level: 'city', localLevelLabel: 'LGA', name: 'Abeokuta South', lon: 3.347, lat: 7.155 },
  { id: 'city_ogun_ota', parentId: 'ng_og', level: 'city', localLevelLabel: 'LGA', name: 'Ado-Odo/Ota', lon: 3.162, lat: 6.688 },

  // Nigeria Wards / Communities (Locality)
  { id: 'loc_ikeja_gra', parentId: 'city_lagos_ikeja', level: 'locality', localLevelLabel: 'Community', name: 'Ikeja GRA', lon: 3.356, lat: 6.584 },
  { id: 'loc_ikeja_alausa', parentId: 'city_lagos_ikeja', level: 'locality', localLevelLabel: 'Ward', name: 'Alausa / Oregun', lon: 3.362, lat: 6.609 },
  { id: 'loc_ikeja_allen', parentId: 'city_lagos_ikeja', level: 'locality', localLevelLabel: 'Community', name: 'Allen Avenue / Opebi', lon: 3.353, lat: 6.597 },
  { id: 'loc_lekki_p1', parentId: 'city_lagos_lekki', level: 'locality', localLevelLabel: 'Community', name: 'Lekki Phase 1', lon: 3.474, lat: 6.447 },
  { id: 'loc_lekki_vi', parentId: 'city_lagos_lekki', level: 'locality', localLevelLabel: 'Community', name: 'Victoria Island', lon: 3.421, lat: 6.428 },
  { id: 'loc_lekki_ikoyi', parentId: 'city_lagos_lekki', level: 'locality', localLevelLabel: 'Ward', name: 'Ikoyi', lon: 3.435, lat: 6.453 },
  { id: 'loc_lekki_ajah', parentId: 'city_lagos_lekki', level: 'locality', localLevelLabel: 'Community', name: 'Ajah / Sangotedo', lon: 3.575, lat: 6.469 },
  { id: 'loc_yaba_sabo', parentId: 'city_lagos_yaba', level: 'locality', localLevelLabel: 'Community', name: 'Sabo / Alagomeji', lon: 3.377, lat: 6.506 },
  { id: 'loc_yaba_akoka', parentId: 'city_lagos_yaba', level: 'locality', localLevelLabel: 'Community', name: 'Akoka / UNILAG', lon: 3.388, lat: 6.519 },
  { id: 'loc_yaba_eb', parentId: 'city_lagos_yaba', level: 'locality', localLevelLabel: 'Ward', name: 'Ebute Metta', lon: 3.381, lat: 6.484 },
  { id: 'loc_surulere_adeniran', parentId: 'city_lagos_surulere', level: 'locality', localLevelLabel: 'Community', name: 'Adeniran Ogunsanya', lon: 3.356, lat: 6.498 },
  { id: 'loc_surulere_aguda', parentId: 'city_lagos_surulere', level: 'locality', localLevelLabel: 'Ward', name: 'Aguda / Coker', lon: 3.342, lat: 6.492 },
  { id: 'loc_alimosho_egbeda', parentId: 'city_lagos_alimosho', level: 'locality', localLevelLabel: 'Community', name: 'Egbeda / Akowonjo', lon: 3.293, lat: 6.597 },
  { id: 'loc_alimosho_ikotun', parentId: 'city_lagos_alimosho', level: 'locality', localLevelLabel: 'Ward', name: 'Ikotun / Igando', lon: 3.257, lat: 6.548 },
  { id: 'loc_ikorodu_central', parentId: 'city_lagos_ikorodu', level: 'locality', localLevelLabel: 'Ward', name: 'Ikorodu Central', lon: 3.51, lat: 6.619 },
  { id: 'loc_ikorodu_igbogbo', parentId: 'city_lagos_ikorodu', level: 'locality', localLevelLabel: 'Community', name: 'Igbogbo', lon: 3.524, lat: 6.592 },
  { id: 'loc_kosofe_magodo', parentId: 'city_lagos_kosofe', level: 'locality', localLevelLabel: 'Community', name: 'Magodo / Shangisha', lon: 3.381, lat: 6.616 },
  { id: 'loc_kosofe_gbagada', parentId: 'city_lagos_kosofe', level: 'locality', localLevelLabel: 'Community', name: 'Gbagada', lon: 3.39, lat: 6.556 },
  { id: 'loc_warri_gra', parentId: 'city_delta_warri', level: 'locality', localLevelLabel: 'Community', name: 'Warri GRA', lon: 5.744, lat: 5.518 },
  { id: 'loc_warri_ogunnu', parentId: 'city_delta_warri', level: 'locality', localLevelLabel: 'Ward', name: 'Ogunnu / Edjeba', lon: 5.728, lat: 5.523 },
  { id: 'loc_warri_okere', parentId: 'city_delta_warri', level: 'locality', localLevelLabel: 'Ward', name: 'Okere / Ekurede', lon: 5.756, lat: 5.514 },
  { id: 'loc_asaba_okpanam', parentId: 'city_delta_asaba', level: 'locality', localLevelLabel: 'Community', name: 'Okpanam / Core Area', lon: 6.697, lat: 6.22 },
  { id: 'loc_asaba_gra', parentId: 'city_delta_asaba', level: 'locality', localLevelLabel: 'Ward', name: 'Asaba GRA / Summit', lon: 6.727, lat: 6.198 },
  { id: 'loc_ughelli_oteri', parentId: 'city_delta_ughelli', level: 'locality', localLevelLabel: 'Community', name: 'Oteri / Ekiugbo', lon: 6.008, lat: 5.495 },
  { id: 'loc_uvwie_pti', parentId: 'city_delta_uvwie', level: 'locality', localLevelLabel: 'Community', name: 'PTI / Effurun', lon: 5.79, lat: 5.565 },
  { id: 'loc_wuse_ii', parentId: 'city_abuja_wuse', level: 'locality', localLevelLabel: 'District', name: 'Wuse II / Maitama', lon: 7.479, lat: 9.08 },
  { id: 'loc_wuse_garki', parentId: 'city_abuja_wuse', level: 'locality', localLevelLabel: 'District', name: 'Garki / Central Area', lon: 7.488, lat: 9.039 },
  { id: 'loc_wuse_gwarinpa', parentId: 'city_abuja_wuse', level: 'locality', localLevelLabel: 'District', name: 'Gwarinpa / Lifecamp', lon: 7.405, lat: 9.108 },
  { id: 'loc_bwari_kubwa', parentId: 'city_abuja_bwari', level: 'locality', localLevelLabel: 'Community', name: 'Kubwa', lon: 7.345, lat: 9.156 },
  { id: 'loc_ph_gra', parentId: 'city_rivers_ph', level: 'locality', localLevelLabel: 'Community', name: 'Old & New GRA', lon: 7.01, lat: 4.823 },
  { id: 'loc_ph_dline', parentId: 'city_rivers_ph', level: 'locality', localLevelLabel: 'Ward', name: 'D-Line / Diobu', lon: 7.001, lat: 4.797 },
  { id: 'loc_obio_rumuokoro', parentId: 'city_rivers_obio', level: 'locality', localLevelLabel: 'Community', name: 'Rumuokoro / Choba', lon: 6.998, lat: 4.868 },
  { id: 'loc_kano_sabongari', parentId: 'city_kano_city', level: 'locality', localLevelLabel: 'Ward', name: 'Sabon Gari / Fagge', lon: 8.532, lat: 12.011 },
  { id: 'loc_kano_nassarawa_gra', parentId: 'city_kano_nassarawa', level: 'locality', localLevelLabel: 'Community', name: 'Nassarawa GRA', lon: 8.555, lat: 11.999 },
  { id: 'loc_ibadan_bodija', parentId: 'city_oyo_ibadan', level: 'locality', localLevelLabel: 'Community', name: 'Bodija / UI', lon: 3.909, lat: 7.43 },
  { id: 'loc_ibadan_mokola', parentId: 'city_oyo_ibadan', level: 'locality', localLevelLabel: 'Ward', name: 'Mokola / Samonda', lon: 3.892, lat: 7.405 },
  { id: 'loc_abeokuta_panseke', parentId: 'city_ogun_abeokuta', level: 'locality', localLevelLabel: 'Community', name: 'Panseke / Oke-Ilewo', lon: 3.344, lat: 7.133 },
  { id: 'loc_ota_sango', parentId: 'city_ogun_ota', level: 'locality', localLevelLabel: 'Community', name: 'Sango Ota / Canaanland', lon: 3.162, lat: 6.688 },

  // Ghana Regions, Districts & Communities
  { id: 'gh_aa', parentId: 'ctry_gh', level: 'admin1', localLevelLabel: 'Region', name: 'Greater Accra', lon: -0.187, lat: 5.603 },
  { id: 'gh_ah', parentId: 'ctry_gh', level: 'admin1', localLevelLabel: 'Region', name: 'Ashanti', lon: -1.624, lat: 6.688 },
  { id: 'city_accra', parentId: 'gh_aa', level: 'city', localLevelLabel: 'Metro District', name: 'Accra Metropolitan', lon: -0.187, lat: 5.603 },
  { id: 'city_gh_tema', parentId: 'gh_aa', level: 'city', localLevelLabel: 'Metro District', name: 'Tema Metropolitan', lon: -0.017, lat: 5.669 },
  { id: 'city_kumasi', parentId: 'gh_ah', level: 'city', localLevelLabel: 'Metro District', name: 'Kumasi Metropolitan', lon: -1.624, lat: 6.688 },
  { id: 'loc_accra_osu', parentId: 'city_accra', level: 'locality', localLevelLabel: 'Community', name: 'Osu / Airport City', lon: -0.175, lat: 5.565 },
  { id: 'loc_accra_eastlegon', parentId: 'city_accra', level: 'locality', localLevelLabel: 'Community', name: 'East Legon', lon: -0.153, lat: 5.636 },
  { id: 'loc_tema_comm11', parentId: 'city_gh_tema', level: 'locality', localLevelLabel: 'Community', name: 'Community 11 / Sakumono', lon: -0.045, lat: 5.654 },
  { id: 'loc_kumasi_ahodwo', parentId: 'city_kumasi', level: 'locality', localLevelLabel: 'Sub-Metro', name: 'Ahodwo / Nhyiaeso', lon: -1.629, lat: 6.667 },

  // Kenya Counties, Sub-Counties & Wards
  { id: 'ke_nb', parentId: 'ctry_ke', level: 'admin1', localLevelLabel: 'County', name: 'Nairobi County', lon: 36.821, lat: -1.292 },
  { id: 'ke_mb', parentId: 'ctry_ke', level: 'admin1', localLevelLabel: 'County', name: 'Mombasa County', lon: 39.668, lat: -4.043 },
  { id: 'city_nairobi', parentId: 'ke_nb', level: 'city', localLevelLabel: 'Sub-County', name: 'Nairobi Central / Westlands', lon: 36.821, lat: -1.292 },
  { id: 'city_ke_embakasi', parentId: 'ke_nb', level: 'city', localLevelLabel: 'Sub-County', name: 'Embakasi East', lon: 36.906, lat: -1.309 },
  { id: 'city_mombasa', parentId: 'ke_mb', level: 'city', localLevelLabel: 'Sub-County', name: 'Nyali / Mvita', lon: 39.668, lat: -4.043 },
  { id: 'loc_nairobi_kilimani', parentId: 'city_nairobi', level: 'locality', localLevelLabel: 'Ward', name: 'Kilimani', lon: 36.787, lat: -1.29 },
  { id: 'loc_nairobi_westlands', parentId: 'city_nairobi', level: 'locality', localLevelLabel: 'Ward', name: 'Westlands / Parklands', lon: 36.809, lat: -1.268 },
  { id: 'loc_mombasa_nyali', parentId: 'city_mombasa', level: 'locality', localLevelLabel: 'Ward', name: 'Nyali Estate', lon: 39.708, lat: -4.034 },

  // South Africa Provinces, Metros & Townships/Suburbs
  { id: 'za_gp', parentId: 'ctry_za', level: 'admin1', localLevelLabel: 'Province', name: 'Gauteng', lon: 28.047, lat: -26.204 },
  { id: 'za_wc', parentId: 'ctry_za', level: 'admin1', localLevelLabel: 'Province', name: 'Western Cape', lon: 18.424, lat: -33.924 },
  { id: 'city_jhb', parentId: 'za_gp', level: 'city', localLevelLabel: 'Metro', name: 'City of Johannesburg', lon: 28.047, lat: -26.204 },
  { id: 'city_cpt', parentId: 'za_wc', level: 'city', localLevelLabel: 'Metro', name: 'City of Cape Town', lon: 18.424, lat: -33.924 },
  { id: 'loc_jhb_sandton', parentId: 'city_jhb', level: 'locality', localLevelLabel: 'Suburb', name: 'Sandton / Rosebank', lon: 28.054, lat: -26.107 },
  { id: 'loc_jhb_soweto', parentId: 'city_jhb', level: 'locality', localLevelLabel: 'Township', name: 'Soweto', lon: 27.854, lat: -26.267 },
  { id: 'loc_cpt_bowl', parentId: 'city_cpt', level: 'locality', localLevelLabel: 'District', name: 'City Bowl / Sea Point', lon: 18.414, lat: -33.922 },
  { id: 'loc_cpt_khayelitsha', parentId: 'city_cpt', level: 'locality', localLevelLabel: 'Township', name: 'Khayelitsha', lon: 18.678, lat: -34.037 },

  // Egypt
  { id: 'eg_c', parentId: 'ctry_eg', level: 'admin1', localLevelLabel: 'Governorate', name: 'Cairo Governorate', lon: 31.235, lat: 30.044 },
  { id: 'city_cairo', parentId: 'eg_c', level: 'city', localLevelLabel: 'District', name: 'Cairo Central', lon: 31.235, lat: 30.044 },
  { id: 'loc_cairo_zamalek', parentId: 'city_cairo', level: 'locality', localLevelLabel: 'Neighborhood', name: 'Zamalek / Maadi', lon: 31.22, lat: 30.062 },

  // United Kingdom
  { id: 'gb_ldn', parentId: 'ctry_gb', level: 'admin1', localLevelLabel: 'Region', name: 'Greater London', lon: -0.127, lat: 51.507 },
  { id: 'gb_nw', parentId: 'ctry_gb', level: 'admin1', localLevelLabel: 'Region', name: 'North West England', lon: -2.242, lat: 53.48 },
  { id: 'city_london', parentId: 'gb_ldn', level: 'city', localLevelLabel: 'Metro', name: 'London', lon: -0.127, lat: 51.507 },
  { id: 'city_manchester', parentId: 'gb_nw', level: 'city', localLevelLabel: 'Metro', name: 'Manchester', lon: -2.242, lat: 53.48 },
  { id: 'loc_ldn_hackney', parentId: 'city_london', level: 'locality', localLevelLabel: 'Borough', name: 'Hackney / Shoreditch', lon: -0.055, lat: 51.545 },
  { id: 'loc_ldn_westminster', parentId: 'city_london', level: 'locality', localLevelLabel: 'Borough', name: 'Westminster', lon: -0.135, lat: 51.497 },
  { id: 'loc_ldn_croydon', parentId: 'city_london', level: 'locality', localLevelLabel: 'Borough', name: 'Croydon', lon: -0.098, lat: 51.376 },
  { id: 'loc_mcr_central', parentId: 'city_manchester', level: 'locality', localLevelLabel: 'District', name: 'Northern Quarter / Salford', lon: -2.237, lat: 53.484 },

  // Germany
  { id: 'de_be', parentId: 'ctry_de', level: 'admin1', localLevelLabel: 'State (Land)', name: 'Berlin', lon: 13.405, lat: 52.52 },
  { id: 'de_by', parentId: 'ctry_de', level: 'admin1', localLevelLabel: 'State (Land)', name: 'Bavaria', lon: 11.582, lat: 48.135 },
  { id: 'city_berlin', parentId: 'de_be', level: 'city', localLevelLabel: 'City', name: 'Berlin', lon: 13.405, lat: 52.52 },
  { id: 'city_munich', parentId: 'de_by', level: 'city', localLevelLabel: 'City', name: 'Munich', lon: 11.582, lat: 48.135 },
  { id: 'loc_ber_mitte', parentId: 'city_berlin', level: 'locality', localLevelLabel: 'Borough', name: 'Mitte / Kreuzberg', lon: 13.405, lat: 52.52 },

  // France
  { id: 'fr_idf', parentId: 'ctry_fr', level: 'admin1', localLevelLabel: 'Région', name: 'Île-de-France', lon: 2.352, lat: 48.856 },
  { id: 'city_paris', parentId: 'fr_idf', level: 'city', localLevelLabel: 'City', name: 'Paris', lon: 2.352, lat: 48.856 },
  { id: 'loc_par_marais', parentId: 'city_paris', level: 'locality', localLevelLabel: 'Arrondissement', name: 'Le Marais / Bastille', lon: 2.362, lat: 48.857 },

  // United States
  { id: 'us_ca', parentId: 'ctry_us', level: 'admin1', localLevelLabel: 'State', name: 'California', lon: -119.417, lat: 36.778 },
  { id: 'us_ny', parentId: 'ctry_us', level: 'admin1', localLevelLabel: 'State', name: 'New York', lon: -74.006, lat: 40.712 },
  { id: 'us_tx', parentId: 'ctry_us', level: 'admin1', localLevelLabel: 'State', name: 'Texas', lon: -96.797, lat: 32.776 },
  { id: 'city_la', parentId: 'us_ca', level: 'city', localLevelLabel: 'City', name: 'Los Angeles', lon: -118.243, lat: 34.052 },
  { id: 'city_nyc', parentId: 'us_ny', level: 'city', localLevelLabel: 'City', name: 'New York City', lon: -74.006, lat: 40.712 },
  { id: 'city_austin', parentId: 'us_tx', level: 'city', localLevelLabel: 'City', name: 'Austin', lon: -97.743, lat: 30.267 },
  { id: 'loc_la_downtown', parentId: 'city_la', level: 'locality', localLevelLabel: 'Neighborhood', name: 'Downtown / Arts District', lon: -118.243, lat: 34.052 },
  { id: 'loc_la_sm', parentId: 'city_la', level: 'locality', localLevelLabel: 'Neighborhood', name: 'Santa Monica / Venice', lon: -118.491, lat: 34.019 },
  { id: 'loc_nyc_bk', parentId: 'city_nyc', level: 'locality', localLevelLabel: 'Borough', name: 'Brooklyn', lon: -73.944, lat: 40.678 },
  { id: 'loc_nyc_mn', parentId: 'city_nyc', level: 'locality', localLevelLabel: 'Borough', name: 'Manhattan', lon: -73.971, lat: 40.783 },
  { id: 'loc_atx_east', parentId: 'city_austin', level: 'locality', localLevelLabel: 'District', name: 'East Austin / Downtown', lon: -97.721, lat: 30.262 },

  // Canada
  { id: 'ca_on', parentId: 'ctry_ca', level: 'admin1', localLevelLabel: 'Province', name: 'Ontario', lon: -79.383, lat: 43.653 },
  { id: 'city_toronto', parentId: 'ca_on', level: 'city', localLevelLabel: 'City', name: 'Toronto', lon: -79.383, lat: 43.653 },
  { id: 'loc_tor_downtown', parentId: 'city_toronto', level: 'locality', localLevelLabel: 'District', name: 'Downtown Core', lon: -79.383, lat: 43.653 },

  // Brazil
  { id: 'br_sp', parentId: 'ctry_br', level: 'admin1', localLevelLabel: 'State', name: 'São Paulo', lon: -46.633, lat: -23.55 },
  { id: 'city_saopaulo', parentId: 'br_sp', level: 'city', localLevelLabel: 'Municipality', name: 'São Paulo', lon: -46.633, lat: -23.55 },
  { id: 'loc_sp_pinheiros', parentId: 'city_saopaulo', level: 'locality', localLevelLabel: 'District', name: 'Pinheiros / Paulista', lon: -46.682, lat: -23.562 },

  // India
  { id: 'in_mh', parentId: 'ctry_in', level: 'admin1', localLevelLabel: 'State', name: 'Maharashtra', lon: 72.877, lat: 19.076 },
  { id: 'in_ka', parentId: 'ctry_in', level: 'admin1', localLevelLabel: 'State', name: 'Karnataka', lon: 77.594, lat: 12.971 },
  { id: 'city_mumbai', parentId: 'in_mh', level: 'city', localLevelLabel: 'City', name: 'Mumbai', lon: 72.877, lat: 19.076 },
  { id: 'city_bengaluru', parentId: 'in_ka', level: 'city', localLevelLabel: 'City', name: 'Bengaluru', lon: 77.594, lat: 12.971 },
  { id: 'loc_bom_bandra', parentId: 'city_mumbai', level: 'locality', localLevelLabel: 'Ward', name: 'Bandra / Andheri', lon: 72.835, lat: 19.06 },
  { id: 'loc_blr_indiranagar', parentId: 'city_bengaluru', level: 'locality', localLevelLabel: 'Ward', name: 'Indiranagar / Koramangala', lon: 77.641, lat: 12.972 },
];

/**
 * STRICTLY SEPARATED External Demographic Estimates.
 * Source metadata is always returned alongside numbers so admins never confuse
 * macro population estimates with first-party registered platform users.
 */
const BASE_SOURCE = 'UN WPP / World Bank Macro Reference';
const BASE_VINTAGE = '2024 Release (bundled reference)';
const SUB_SOURCE = 'Local Census Projection (bundled ref.)';

const est = (
  geoId: string,
  estimatedPopulation: number,
  addressableAdultPopulation: number,
  medianAge: number,
  urbanSharePct: number,
  internetPenetrationPct: number,
  sourceName: string,
  confidenceLevel: 'high' | 'medium' | 'low',
  coverageNote: string
): ExternalDemographicEstimate => ({
  geoId,
  estimatedPopulation,
  addressableAdultPopulation,
  medianAge,
  urbanSharePct,
  internetPenetrationPct,
  sourceName,
  sourceVintage: '2024 Reference',
  confidenceLevel,
  coverageNote,
  isReferenceEstimate: true,
});

export const EXTERNAL_DEMOGRAPHICS: Record<string, ExternalDemographicEstimate> = {
  // Countries
  ctry_ng: est('ctry_ng', 229152000, 118500000, 18.6, 54.3, 45.5, BASE_SOURCE, 'medium', 'National estimate; sub-national projections vary by census vintage.'),
  ctry_gh: est('ctry_gh', 34427000, 19600000, 21.4, 59.2, 68.2, BASE_SOURCE, 'medium', 'GSS 2021 census adjusted to 2024 UN projection.'),
  ctry_ke: est('ctry_ke', 56433000, 30100000, 20.1, 30.1, 41.0, BASE_SOURCE, 'medium', 'KNBS baseline adjusted to 2024 estimate.'),
  ctry_za: est('ctry_za', 64007000, 42300000, 28.0, 68.8, 74.7, BASE_SOURCE, 'high', 'Stats SA mid-year estimate alignment.'),
  ctry_eg: est('ctry_eg', 116538000, 71800000, 24.5, 43.1, 72.2, BASE_SOURCE, 'high', 'National projection.'),
  ctry_gb: est('ctry_gb', 69138000, 54900000, 40.7, 84.9, 96.3, BASE_SOURCE, 'high', 'ONS census-aligned estimate.'),
  ctry_de: est('ctry_de', 84552000, 70200000, 45.8, 77.8, 94.1, BASE_SOURCE, 'high', 'Destatis / Eurostat reference.'),
  ctry_fr: est('ctry_fr', 66549000, 52800000, 42.3, 81.8, 92.6, BASE_SOURCE, 'high', 'INSEE reference.'),
  ctry_us: est('ctry_us', 345427000, 267800000, 38.9, 83.3, 97.1, BASE_SOURCE, 'high', 'US Census ACS-aligned reference.'),
  ctry_ca: est('ctry_ca', 40100000, 32500000, 40.8, 81.9, 95.8, BASE_SOURCE, 'high', 'StatCan reference.'),
  ctry_br: est('ctry_br', 211999000, 162400000, 34.8, 87.8, 86.6, BASE_SOURCE, 'high', 'IBGE 2022 census adjusted.'),
  ctry_in: est('ctry_in', 1450936000, 992000000, 28.4, 36.9, 52.4, BASE_SOURCE, 'medium', 'UN WPP national projection.'),

  // Admin1
  ng_la: est('ng_la', 16536000, 10900000, 24.1, 95.0, 71.0, 'LBS / NPC Projection', 'medium', 'Sub-national metropolitan estimate.'),
  ng_de: est('ng_de', 6600000, 3650000, 20.5, 54.0, 52.0, 'NPC Projection', 'medium', 'Sub-national state projection.'),
  ng_fc: est('ng_fc', 4026000, 2560000, 23.0, 82.0, 68.5, 'NPC Projection', 'medium', 'FCT metro projection.'),
  ng_ri: est('ng_ri', 8300000, 4820000, 21.4, 61.0, 56.0, 'NPC Projection', 'medium', 'State projection.'),
  ng_kn: est('ng_kn', 16250000, 7900000, 17.5, 39.0, 34.0, 'NPC Projection', 'medium', 'State projection.'),
  ng_oy: est('ng_oy', 8740000, 4920000, 20.9, 64.0, 49.0, 'NPC Projection', 'medium', 'State projection.'),
  ng_og: est('ng_og', 6445000, 3780000, 21.8, 58.0, 54.0, 'NPC Projection', 'medium', 'State projection.'),
  gh_aa: est('gh_aa', 5650000, 3700000, 24.4, 91.0, 79.0, 'GSS Regional Projection', 'medium', 'Regional estimate.'),
  gh_ah: est('gh_ah', 5600000, 3250000, 22.0, 62.0, 64.0, 'GSS Regional Projection', 'medium', 'Regional estimate.'),
  ke_nb: est('ke_nb', 5545000, 3650000, 24.2, 99.0, 74.0, 'KNBS County Projection', 'medium', 'Metro county estimate.'),
  ke_mb: est('ke_mb', 1380000, 860000, 23.1, 96.0, 61.0, 'KNBS County Projection', 'medium', 'Coastal county estimate.'),
  za_gp: est('za_gp', 16098000, 11800000, 29.5, 97.0, 83.0, 'Stats SA Projection', 'high', 'Provincial estimate.'),
  za_wc: est('za_wc', 7433000, 5450000, 30.8, 95.0, 84.5, 'Stats SA Projection', 'high', 'Provincial estimate.'),
  gb_ldn: est('gb_ldn', 9002000, 7150000, 35.8, 100.0, 97.5, 'ONS Regional Projection', 'high', 'Greater London estimate.'),
  gb_nw: est('gb_nw', 7518000, 5980000, 40.3, 85.0, 95.0, 'ONS Regional Projection', 'high', 'North West estimate.'),
  de_be: est('de_be', 3782000, 3180000, 42.1, 100.0, 96.0, 'Destatis Reference', 'high', 'City-state estimate.'),
  de_by: est('de_by', 13435000, 11200000, 44.3, 74.0, 95.0, 'Destatis Reference', 'high', 'State estimate.'),
  us_ca: est('us_ca', 38965000, 30600000, 37.9, 94.2, 97.4, 'US Census ACS', 'high', 'State estimate.'),
  us_ny: est('us_ny', 19571000, 15650000, 39.8, 87.9, 96.8, 'US Census ACS', 'high', 'State estimate.'),
  us_tx: est('us_tx', 30503000, 22900000, 35.6, 83.7, 96.1, 'US Census ACS', 'high', 'State estimate.'),
  ca_on: est('ca_on', 15997000, 13050000, 40.4, 86.0, 96.5, 'StatCan Projection', 'high', 'Province estimate.'),
  br_sp: est('br_sp', 44411000, 34800000, 36.2, 96.4, 90.2, 'IBGE Projection', 'high', 'State estimate.'),
  in_mh: est('in_mh', 127684000, 91200000, 31.1, 48.0, 62.0, 'Census India Projection', 'medium', 'State estimate.'),
  in_ka: est('in_ka', 68128000, 49300000, 30.2, 43.0, 59.0, 'Census India Projection', 'medium', 'State estimate.'),
  eg_c: est('eg_c', 10250000, 7100000, 27.1, 100.0, 82.0, 'CAPMAS Estimate', 'medium', 'Governorate estimate.'),
  fr_idf: est('fr_idf', 12420000, 9850000, 38.7, 96.0, 95.8, 'INSEE Projection', 'high', 'Region estimate.'),

  // Nigeria LGAs (Reference estimates for opportunity gap analysis)
  city_lagos_ikeja: est('city_lagos_ikeja', 940000, 645000, 25.4, 99.0, 82.0, SUB_SOURCE, 'medium', 'LGA commercial hub estimate.'),
  city_lagos_lekki: est('city_lagos_lekki', 1280000, 890000, 27.2, 98.0, 88.0, SUB_SOURCE, 'medium', 'High-income residential corridor.'),
  city_lagos_yaba: est('city_lagos_yaba', 720000, 515000, 23.1, 99.0, 84.0, SUB_SOURCE, 'medium', 'Dense student & tech cluster.'),
  city_lagos_surulere: est('city_lagos_surulere', 1120000, 760000, 24.8, 99.0, 78.0, SUB_SOURCE, 'medium', 'Established urban LGA.'),
  city_lagos_alimosho: est('city_lagos_alimosho', 2450000, 1480000, 22.9, 92.0, 64.0, SUB_SOURCE, 'low', 'Most populous Lagos LGA; high headroom.'),
  city_lagos_ikorodu: est('city_lagos_ikorodu', 1180000, 710000, 22.4, 78.0, 61.0, SUB_SOURCE, 'low', 'Fast-growing peri-urban corridor.'),
  city_lagos_kosofe: est('city_lagos_kosofe', 1150000, 755000, 24.6, 94.0, 73.0, SUB_SOURCE, 'medium', 'Key mainland residential LGA.'),
  city_delta_warri: est('city_delta_warri', 640000, 395000, 22.8, 86.0, 62.0, SUB_SOURCE, 'medium', 'Primary Delta commercial metro.'),
  city_delta_asaba: est('city_delta_asaba', 420000, 275000, 23.6, 82.0, 66.0, SUB_SOURCE, 'medium', 'State capital administrative hub.'),
  city_delta_ughelli: est('city_delta_ughelli', 485000, 270000, 20.9, 54.0, 48.0, SUB_SOURCE, 'low', 'Regional town cluster.'),
  city_delta_uvwie: est('city_delta_uvwie', 360000, 235000, 23.1, 88.0, 64.0, SUB_SOURCE, 'medium', 'Adjacent Warri urban LGA.'),
  city_delta_ethiope: est('city_delta_ethiope', 310000, 180000, 20.2, 46.0, 45.0, SUB_SOURCE, 'low', 'Emerging university corridor.'),
  city_abuja_wuse: est('city_abuja_wuse', 1950000, 1340000, 25.0, 96.0, 81.0, SUB_SOURCE, 'medium', 'Core FCT administrative & retail council.'),
  city_abuja_bwari: est('city_abuja_bwari', 590000, 370000, 22.4, 72.0, 63.0, SUB_SOURCE, 'low', 'Satellite commuter council.'),
  city_abuja_gwagwalada: est('city_abuja_gwagwalada', 460000, 280000, 21.8, 65.0, 58.0, SUB_SOURCE, 'low', 'Fast-expanding FCT council.'),
  city_rivers_ph: est('city_rivers_ph', 1240000, 790000, 23.9, 97.0, 72.0, SUB_SOURCE, 'medium', 'Core Port Harcourt LGA.'),
  city_rivers_obio: est('city_rivers_obio', 1120000, 705000, 23.2, 88.0, 68.0, SUB_SOURCE, 'medium', 'Suburban industrial & student LGA.'),
  city_kano_city: est('city_kano_city', 1080000, 560000, 19.2, 91.0, 46.0, SUB_SOURCE, 'low', 'Historic urban commercial center.'),
  city_kano_nassarawa: est('city_kano_nassarawa', 1190000, 625000, 19.8, 86.0, 51.0, SUB_SOURCE, 'low', 'Commercial/GRA Kano LGA.'),
  city_oyo_ibadan: est('city_oyo_ibadan', 760000, 480000, 22.6, 94.0, 65.0, SUB_SOURCE, 'medium', 'University & tech hub LGA.'),
  city_oyo_ibadan_sw: est('city_oyo_ibadan_sw', 680000, 420000, 22.1, 90.0, 60.0, SUB_SOURCE, 'low', 'Commercial southwest LGA.'),
  city_ogun_abeokuta: est('city_ogun_abeokuta', 560000, 345000, 22.9, 86.0, 62.0, SUB_SOURCE, 'low', 'State capital LGA.'),
  city_ogun_ota: est('city_ogun_ota', 1040000, 635000, 22.3, 84.0, 63.0, SUB_SOURCE, 'low', 'Industrial Lagos-border corridor.'),

  // Select International City/Districts
  city_accra: est('city_accra', 1780000, 1210000, 25.1, 99.0, 83.0, SUB_SOURCE, 'medium', 'Greater Accra core metro.'),
  city_gh_tema: est('city_gh_tema', 590000, 395000, 25.4, 96.0, 80.0, SUB_SOURCE, 'medium', 'Port & industrial metro.'),
  city_kumasi: est('city_kumasi', 2150000, 1340000, 22.8, 89.0, 69.0, SUB_SOURCE, 'medium', 'Ashanti commercial capital.'),
  city_nairobi: est('city_nairobi', 1620000, 1120000, 25.6, 100.0, 84.0, SUB_SOURCE, 'medium', 'Core Nairobi business & lifestyle hub.'),
  city_ke_embakasi: est('city_ke_embakasi', 980000, 635000, 23.4, 95.0, 72.0, SUB_SOURCE, 'low', 'Dense residential sub-county.'),
  city_mombasa: est('city_mombasa', 610000, 395000, 23.9, 98.0, 66.0, SUB_SOURCE, 'medium', 'Coastal tourism & trade hub.'),
  city_jhb: est('city_jhb', 6100000, 4450000, 29.8, 99.0, 86.0, SUB_SOURCE, 'high', 'Johannesburg metro.'),
  city_cpt: est('city_cpt', 4800000, 3550000, 31.2, 98.0, 87.0, SUB_SOURCE, 'high', 'Cape Town metro.'),
  city_london: est('city_london', 9002000, 7150000, 35.8, 100.0, 97.5, 'ONS Estimate', 'high', 'Greater London metro.'),
  city_manchester: est('city_manchester', 2840000, 2240000, 36.2, 97.0, 95.5, 'ONS Estimate', 'high', 'Greater Manchester metro.'),
  city_la: est('city_la', 3890000, 3110000, 36.8, 100.0, 97.0, 'US Census ACS', 'high', 'City of Los Angeles.'),
  city_nyc: est('city_nyc', 8336000, 6680000, 37.9, 100.0, 96.8, 'US Census ACS', 'high', 'New York City five boroughs.'),
  city_austin: est('city_austin', 980000, 785000, 33.9, 98.0, 97.2, 'US Census ACS', 'high', 'City of Austin.'),

  // Select Community / Ward estimates
  loc_ikeja_gra: est('loc_ikeja_gra', 145000, 108000, 28.4, 100.0, 91.0, SUB_SOURCE, 'low', 'High-purchasing-power district.'),
  loc_ikeja_alausa: est('loc_ikeja_alausa', 210000, 148000, 25.1, 100.0, 84.0, SUB_SOURCE, 'low', 'Commercial/government ward.'),
  loc_ikeja_allen: est('loc_ikeja_allen', 180000, 128000, 24.8, 100.0, 86.0, SUB_SOURCE, 'low', 'Retail & services corridor.'),
  loc_lekki_p1: est('loc_lekki_p1', 260000, 195000, 27.9, 100.0, 93.0, SUB_SOURCE, 'low', 'High-engagement digital lifestyle area.'),
  loc_lekki_vi: est('loc_lekki_vi', 190000, 148000, 29.2, 100.0, 94.0, SUB_SOURCE, 'low', 'Finance & tech executive hub.'),
  loc_lekki_ikoyi: est('loc_lekki_ikoyi', 165000, 126000, 31.1, 100.0, 92.0, SUB_SOURCE, 'low', 'Affluent residential ward.'),
  loc_lekki_ajah: est('loc_lekki_ajah', 420000, 278000, 24.3, 94.0, 79.0, SUB_SOURCE, 'low', 'Fast-growing residential community.'),
  loc_yaba_sabo: est('loc_yaba_sabo', 215000, 158000, 23.4, 100.0, 87.0, SUB_SOURCE, 'low', 'Startup & tech innovation corridor.'),
  loc_yaba_akoka: est('loc_yaba_akoka', 185000, 142000, 21.8, 100.0, 85.0, SUB_SOURCE, 'low', 'University campus community.'),
  loc_yaba_eb: est('loc_yaba_eb', 165000, 108000, 24.2, 99.0, 74.0, SUB_SOURCE, 'low', 'Historic mainland ward.'),
  loc_warri_gra: est('loc_warri_gra', 135000, 90000, 25.0, 98.0, 71.0, SUB_SOURCE, 'low', 'Residential & corporate enclave.'),
  loc_warri_ogunnu: est('loc_warri_ogunnu', 155000, 96000, 22.1, 88.0, 58.0, SUB_SOURCE, 'low', 'High-density urban ward.'),
  loc_warri_okere: est('loc_warri_okere', 142000, 88000, 22.5, 89.0, 60.0, SUB_SOURCE, 'low', 'Central commercial ward.'),
  loc_asaba_okpanam: est('loc_asaba_okpanam', 195000, 132000, 24.1, 86.0, 70.0, SUB_SOURCE, 'low', 'Growing Asaba suburb.'),
  loc_asaba_gra: est('loc_asaba_gra', 140000, 94000, 24.8, 92.0, 72.0, SUB_SOURCE, 'low', 'Government core ward.'),
  loc_wuse_ii: est('loc_wuse_ii', 380000, 285000, 27.6, 100.0, 90.0, SUB_SOURCE, 'low', 'Premium retail & hospitality district.'),
  loc_wuse_garki: est('loc_wuse_garki', 410000, 290000, 25.8, 100.0, 84.0, SUB_SOURCE, 'low', 'Administrative center.'),
  loc_wuse_gwarinpa: est('loc_wuse_gwarinpa', 490000, 330000, 24.9, 98.0, 82.0, SUB_SOURCE, 'low', 'Largest residential estate in West Africa.'),
  loc_accra_osu: est('loc_accra_osu', 180000, 134000, 26.2, 100.0, 89.0, SUB_SOURCE, 'low', 'Commercial lifestyle enclave.'),
  loc_accra_eastlegon: est('loc_accra_eastlegon', 225000, 165000, 26.8, 99.0, 90.0, SUB_SOURCE, 'low', 'High-income residential community.'),
  loc_nairobi_kilimani: est('loc_nairobi_kilimani', 210000, 155000, 26.9, 100.0, 89.0, SUB_SOURCE, 'low', 'Young professional ward.'),
  loc_nairobi_westlands: est('loc_nairobi_westlands', 195000, 148000, 27.5, 100.0, 91.0, SUB_SOURCE, 'low', 'Commercial & tech hub.'),
  loc_ldn_hackney: est('loc_ldn_hackney', 260000, 212000, 33.4, 100.0, 98.0, 'ONS Estimate', 'high', 'Inner London borough.'),
  loc_ldn_westminster: est('loc_ldn_westminster', 205000, 174000, 36.1, 100.0, 98.2, 'ONS Estimate', 'high', 'Central London borough.'),
  loc_ldn_croydon: est('loc_ldn_croydon', 392000, 305000, 37.8, 98.0, 96.4, 'ONS Estimate', 'high', 'Outer London borough with high reach.'),
  loc_nyc_bk: est('loc_nyc_bk', 2560000, 2020000, 36.1, 100.0, 96.9, 'US Census ACS', 'high', 'Brooklyn borough.'),
  loc_nyc_mn: est('loc_nyc_mn', 1597000, 1365000, 38.4, 100.0, 97.6, 'US Census ACS', 'high', 'Manhattan borough.'),
};

export const GEO_BY_ID = new Map<string, GeographicEntity>(GEO_ENTITIES.map((g) => [g.id, g]));
export const COUNTRIES = GEO_ENTITIES.filter((g) => g.level === 'country');
export const COUNTRY_BY_ISO_NUM = new Map<string, GeographicEntity>(
  COUNTRIES.filter((c) => c.isoNumeric).map((c) => [c.isoNumeric!, c])
);

export function getAllGeoEntities(db?: Pick<PlatformDatabase, 'customGeoEntities'>): GeographicEntity[] {
  const custom = db?.customGeoEntities;
  if (!custom || !custom.length) return GEO_ENTITIES;
  return [...GEO_ENTITIES, ...custom];
}

export function getGeoEntityById(
  id: string,
  db?: Pick<PlatformDatabase, 'customGeoEntities'>
): GeographicEntity | undefined {
  return GEO_BY_ID.get(id) || db?.customGeoEntities?.find((g) => g.id === id);
}

export function getChildGeoEntities(
  parentId: string,
  db?: Pick<PlatformDatabase, 'customGeoEntities'>
): GeographicEntity[] {
  return getAllGeoEntities(db).filter((g) => g.parentId === parentId);
}

export function getDemographicEstimate(
  geoId: string,
  db?: Pick<PlatformDatabase, 'customDemographics'>
): ExternalDemographicEstimate | null {
  return db?.customDemographics?.[geoId] || EXTERNAL_DEMOGRAPHICS[geoId] || null;
}

export function getGeoBreadcrumb(
  geoId: string,
  db?: Pick<PlatformDatabase, 'customGeoEntities'>
): GeographicEntity[] {
  const trail: GeographicEntity[] = [];
  const seen = new Set<string>();
  let cur = getGeoEntityById(geoId, db);
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id);
    trail.unshift(cur);
    cur = cur.parentId ? getGeoEntityById(cur.parentId, db) : undefined;
  }
  return trail;
}

/**
 * Strictly validates that a supplied location hierarchy forms a valid parent-child chain.
 */
export function resolveGeoLineage(
  input: {
    countryId?: string;
    admin1Id?: string;
    cityId?: string;
    localityId?: string | null;
  },
  db?: Pick<PlatformDatabase, 'customGeoEntities'>
):
  | { ok: true; countryId: string; admin1Id: string; cityId: string; localityId?: string }
  | { ok: false; error: string } {
  const country = input.countryId ? getGeoEntityById(input.countryId, db) : undefined;
  if (!country || country.level !== 'country') {
    return { ok: false, error: 'Please select a valid country.' };
  }

  let admin1 = input.admin1Id ? getGeoEntityById(input.admin1Id, db) : undefined;
  if (admin1) {
    if (admin1.level !== 'admin1' || admin1.parentId !== country.id) {
      return { ok: false, error: 'Selected state/region does not belong to the chosen country.' };
    }
  } else {
    admin1 = getChildGeoEntities(country.id, db).find((g) => g.level === 'admin1');
  }
  const resolvedAdmin1Id = admin1?.id || country.id;

  let city = input.cityId ? getGeoEntityById(input.cityId, db) : undefined;
  if (city) {
    if (city.level !== 'city' || (admin1 && city.parentId !== admin1.id)) {
      return { ok: false, error: 'Selected city/LGA does not belong to the chosen state/region.' };
    }
  } else if (admin1) {
    city = getChildGeoEntities(admin1.id, db).find((g) => g.level === 'city');
  }
  const resolvedCityId = city?.id || resolvedAdmin1Id;

  let resolvedLocalityId: string | undefined;
  if (input.localityId) {
    const loc = getGeoEntityById(input.localityId, db);
    if (!loc || loc.level !== 'locality' || !city || loc.parentId !== city.id) {
      return { ok: false, error: 'Selected ward/community does not belong to the chosen city/LGA.' };
    }
    resolvedLocalityId = loc.id;
  }

  return {
    ok: true,
    countryId: country.id,
    admin1Id: resolvedAdmin1Id,
    cityId: resolvedCityId,
    localityId: resolvedLocalityId,
  };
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
