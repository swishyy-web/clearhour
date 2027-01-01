/** Every number used by the model points at one of these entries. */
export interface Source {
  id: string;
  group: "Air" | "Heat" | "Protection" | "Breathing" | "Signs" | "Data";
  title: string;
  publisher: string;
  year: string;
  url: string;
  usedFor: string;
}

export const SOURCES: Source[] = [
  {
    id: "epa-aqi-2024",
    group: "Air",
    title: "Final Updates to the Air Quality Index (AQI) for Particulate Matter",
    publisher: "US Environmental Protection Agency",
    year: "2024",
    url: "https://www.epa.gov/system/files/documents/2024-02/pm-naaqs-air-quality-index-fact-sheet.pdf",
    usedFor:
      "PM2.5 category breakpoints: 9.0, 35.4, 55.4, 125.4 and 225.4 µg/m³.",
  },
  {
    id: "airnow-guide",
    group: "Air",
    title: "Air Quality Guide for Particle Pollution",
    publisher: "AirNow, US EPA",
    year: "2023",
    url: "https://document.airnow.gov/air-quality-guide-for-particle-pollution.pdf",
    usedFor:
      "Who counts as sensitive, and the Go, Take care and Avoid advice for each AQI category.",
  },
  {
    id: "who-aqg",
    group: "Air",
    title: "WHO global air quality guidelines, Table 3.26",
    publisher: "World Health Organization",
    year: "2021",
    url: "https://www.ncbi.nlm.nih.gov/books/NBK574591/table/ch3.tab26/",
    usedFor:
      "Reference air for the dose comparison: 15 µg/m³ PM2.5 (24-hour level).",
  },
  {
    id: "who-ambient",
    group: "Air",
    title: "Ambient (outdoor) air pollution fact sheet",
    publisher: "World Health Organization",
    year: "2026",
    url: "https://www.who.int/news-room/fact-sheets/detail/ambient-(outdoor)-air-quality-and-health",
    usedFor:
      "Scale of the problem: 4.5 million premature deaths in 2023; 99% of people live above WHO guideline levels.",
  },
  {
    id: "liu-2019",
    group: "Air",
    title:
      "Ambient Particulate Air Pollution and Daily Mortality in 652 Cities (Liu et al.)",
    publisher: "New England Journal of Medicine",
    year: "2019",
    url: "https://doi.org/10.1056/NEJMoa1817364",
    usedFor:
      "Why single days matter: daily deaths rose 0.68% (95% CI 0.59–0.77) per 10 µg/m³ of PM2.5.",
  },
  {
    id: "zheng-2015",
    group: "Air",
    title:
      "Short-term air pollution and asthma emergency visits and admissions: meta-analysis (Zheng et al.)",
    publisher: "PLOS ONE",
    year: "2015",
    url: "https://doi.org/10.1371/journal.pone.0138146",
    usedFor:
      "Why asthma is flagged: relative risk 1.023 (95% CI 1.015–1.031) per 10 µg/m³ of PM2.5; 1.025 in children.",
  },
  {
    id: "mccreanor-2007",
    group: "Air",
    title:
      "Respiratory Effects of Exposure to Diesel Traffic in Persons with Asthma (McCreanor et al.)",
    publisher: "New England Journal of Medicine",
    year: "2007",
    url: "https://doi.org/10.1056/NEJMoa071535",
    usedFor:
      "Evidence that changing exposure changes lungs: a 2-hour walk on a busy street cut FEV1 by up to 6.1% in adults with asthma, significantly more than the same walk in a park.",
  },
  {
    id: "rahman-2022",
    group: "Heat",
    title:
      "The Effects of Coexposure to Extremes of Heat and Particulate Air Pollution on Mortality in California (Rahman et al.)",
    publisher: "American Journal of Respiratory and Critical Care Medicine",
    year: "2022",
    url: "https://doi.org/10.1164/rccm.202204-0657OC",
    usedFor:
      "Why heat and air are planned together: deaths rose 6.1% on extreme heat days, 5.0% on extreme PM2.5 days, and 21.0% (95% CI 6.6–37.3) when both hit.",
  },
  {
    id: "nws-hi",
    group: "Heat",
    title: "What is the heat index?",
    publisher: "US National Weather Service",
    year: "Accessed 2026",
    url: "https://www.weather.gov/ama/heatindex",
    usedFor:
      "Heat index regression, the 80, 90, 103 and 125 °F categories, and the up to 15 °F direct sun increase.",
  },
  {
    id: "wpc-hi",
    group: "Heat",
    title: "The Heat Index Equation",
    publisher: "NOAA Weather Prediction Center",
    year: "Accessed 2026",
    url: "https://www.wpc.ncep.noaa.gov/html/heatindex_equation.shtml",
    usedFor:
      "Simple formula for milder conditions and the low and high humidity adjustments.",
  },
  {
    id: "osha-nprm",
    group: "Heat",
    title:
      "Heat Injury and Illness Prevention in Outdoor and Indoor Work Settings (proposed rule)",
    publisher: "US Occupational Safety and Health Administration",
    year: "2024",
    url: "https://www.federalregister.gov/d/2024-14824",
    usedFor:
      "Heat index triggers of 80 °F and 90 °F, and a 15-minute rest break every 2 hours at the higher one. This is a proposed US rule, not a law.",
  },
  {
    id: "niosh-heat",
    group: "Heat",
    title: "Heat stress: recommendations",
    publisher: "CDC / NIOSH",
    year: "2026",
    url: "https://www.cdc.gov/niosh/heat-stress/recommendations/index.html",
    usedFor:
      "Water: 1 cup (8 oz) every 15–20 minutes for moderate activity under 2 hours in heat, and no more than 6 cups an hour.",
  },
  {
    id: "who-work-heat",
    group: "Heat",
    title: "WHO, WMO issue new report and guidance on workplace heat stress",
    publisher: "World Health Organization / WMO",
    year: "2025",
    url: "https://www.who.int/news/item/22-08-2025-who-wmo-issue-new-report-and-guidance-to-protect-workers-from-increasing-heat-stress",
    usedFor:
      "Who is affected: more than 2.4 billion workers exposed to excessive heat and over 22.85 million injuries a year.",
  },
  {
    id: "hrsd-ban",
    group: "Heat",
    title: "Midday work ban under direct sunlight",
    publisher:
      "Saudi Ministry of Human Resources and Social Development",
    year: "2024",
    url: "https://hrsd.gov.sa/en/media-center/news/100620246",
    usedFor:
      "Outdoor workers in Saudi Arabia: 12:00–15:00 is blocked from 15 June to 15 September.",
  },
  {
    id: "epa-efh6",
    group: "Breathing",
    title: "Exposure Factors Handbook, Chapter 6: Inhalation Rates, Table 6-2",
    publisher: "US Environmental Protection Agency",
    year: "2011",
    url: "https://www.epa.gov/sites/production/files/2015-09/documents/efh-chapter06.pdf",
    usedFor:
      "Average air breathed per minute for each age group and effort level.",
  },
  {
    id: "allen-2012",
    group: "Protection",
    title:
      "Modeling the Residential Infiltration of Outdoor PM2.5 in MESA Air (Allen et al.)",
    publisher: "Environmental Health Perspectives",
    year: "2012",
    url: "https://doi.org/10.1289/ehp.1104447",
    usedFor:
      "Going indoors is not zero exposure: on average 62% (SD 21%) of outdoor PM2.5 got into US homes.",
  },
  {
    id: "pac-review",
    group: "Protection",
    title:
      "Contextual Factors That Impact the Performance of Portable Air Cleaners: A Critical Review",
    publisher: "Environmental Science & Technology",
    year: "2026",
    url: "https://doi.org/10.1021/acs.est.5c12929",
    usedFor:
      "Range allowed for the air cleaner slider: average indoor PM2.5 reductions of 6.3–82.7% across 41 randomized home trials.",
  },
  {
    id: "osha-apf",
    group: "Protection",
    title: "Assigned Protection Factors for the Revised Respiratory Protection Standard",
    publisher: "US Occupational Safety and Health Administration",
    year: "2009",
    url: "https://www.osha.gov/sites/default/files/publications/3352-APF-respirators.pdf",
    usedFor:
      "Upper limit for the mask slider: a protection factor of 10 (90% less) for fit-tested half masks, including filtering facepieces.",
  },
  {
    id: "epa-mask",
    group: "Protection",
    title: "Wildfire Smoke Course: Strategies to Reduce Exposure Outdoors",
    publisher: "US Environmental Protection Agency",
    year: "Accessed 2026",
    url: "https://www.epa.gov/wildfire-smoke-course/strategies-reduce-exposure-outdoors",
    usedFor:
      "Mask cautions: surgical and dust masks do not work for smoke, respirators do not fit very young children, and they can add to heat illness risk.",
  },
  {
    id: "eccc-wind-chill", group: "Heat",
    title: "Wind chill and the Wind Chill Index",
    publisher: "Environment and Climate Change Canada", year: "2025",
    url: "https://www.canada.ca/en/services/environment/weather/severeweather/wind-chill-index.html",
    usedFor: "Cold risk bands. At a wind chill of -28 to -39, bare skin can freeze in 10 to 30 minutes. Our wind chill formula is checked against the values on this page.",
  },
  {
    id: "niosh-illness", group: "Signs",
    title: "Heat-related Illnesses", publisher: "CDC NIOSH", year: "2026",
    url: "https://www.cdc.gov/niosh/heat-stress/about/illnesses.html",
    usedFor: "Signs and first aid for heat stroke, heat exhaustion and muscle breakdown (rhabdo).",
  },
  {
    id: "niosh-cold", group: "Signs",
    title: "Cold-related Illnesses in Workers", publisher: "CDC NIOSH", year: "2026",
    url: "https://www.cdc.gov/niosh/cold-stress/about/related-illness.html",
    usedFor: "Signs and first aid for hypothermia and frostbite.",
  },
  {
    id: "medline-asthma", group: "Signs",
    title: "Signs of an asthma attack", publisher: "MedlinePlus, US National Library of Medicine", year: "2026",
    url: "https://medlineplus.gov/ency/patientinstructions/000062.htm",
    usedFor: "Early signs of an asthma attack, and the danger signs that need an emergency call.",
  },
  {
    id: "nhs-asthma", group: "Signs",
    title: "Asthma: how to treat an asthma attack", publisher: "NHS", year: "2026",
    url: "https://www.nhs.uk/conditions/asthma/",
    usedFor: "First steps in an asthma attack: sit up straight, use a reliever inhaler, and when to call for help.",
  },
  {
    id: "aha-heart", group: "Signs",
    title: "Warning Signs of a Heart Attack", publisher: "American Heart Association", year: "2024",
    url: "https://www.heart.org/en/health-topics/heart-attack/warning-signs-of-a-heart-attack",
    usedFor: "Chest pain or pressure means calling the emergency number.",
  },
  {
    id: "open-meteo",
    group: "Data",
    title: "Open-Meteo weather, air quality and geocoding APIs",
    publisher: "Open-Meteo, using Copernicus CAMS air quality data",
    year: "Live",
    url: "https://open-meteo.com/en/docs/air-quality-api",
    usedFor:
      "All hourly PM2.5, PM10, ozone, temperature, humidity and wind values. Licensed CC BY 4.0.",
  },
  {
    id: "saudi-pm25",
    group: "Data",
    title: "Variability and Trends of PM2.5 Across Different Climatic Zones in Saudi Arabia (Munir et al.)",
    publisher: "Atmosphere",
    year: "2025",
    url: "https://doi.org/10.3390/atmos16040463",
    usedFor:
      "Check on the live model: Riyadh's PM2.5 averaged 47.58 µg/m³ over 2001–2023 in a different dataset (MERRA-2).",
  },
];

export const sourceById = (id: string): Source => {
  const found = SOURCES.find((s) => s.id === id);
  if (!found) throw new Error(`Unknown source: ${id}`);
  return found;
};
