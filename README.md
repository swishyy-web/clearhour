# ClearHour

**Find the hour when outdoor work or play costs your body the least.**

Made for HackTheCure 2026, Environmental Development and Disease Detection & Prevention tracks.

![ClearHour advising a Cairo delivery rider to start at 16:00 instead of 12:00](docs/answer.jpg)

**Live site:** https://swishyy-web.github.io/clearhour/

## The problem

Air quality apps say "unhealthy today". That does not help a delivery rider, a building crew or a parent who still has to go out. They can often change **when** they go, how hard they work, and what protection they use, but no one shows them which change is worth making.

It matters because heat and dirty air add up. In a California study, deaths rose 6.1% on extreme heat days, 5.0% on extreme PM2.5 days, and 21.0% when both hit together ([Rahman et al., 2022](https://doi.org/10.1164/rccm.202204-0657OC)). WHO and WMO count more than 2.4 billion workers exposed to excessive heat ([2025](https://www.who.int/news/item/22-08-2025-who-wmo-issue-new-report-and-guidance-to-protect-workers-from-increasing-heat-stress)).

## What it does

1. **Search any city** and get live hourly PM2.5, PM10, ozone and "feels like" heat.
2. **Say who is going out**: age, effort, asthma or lung disease, heart disease, pregnancy, outdoor work, direct sun.
3. **Get one clear answer**, such as "Go at 16:00, not 12:00", with every hour rated Go, Take care or Avoid. If no hour is good, it says so.
4. **Test what helps**: move the time, lower the effort, rest indoors, run an air cleaner, wear an N95. Bars show the PM2.5 breathed in after each step.
5. **See it from the inside.** Two giant glass lungs stand in a desert. The light follows the hour, the dust storm follows that hour's PM2.5, and sand fills the lungs in proportion to the dose. Scrolling dives down the windpipe during your plan, then shows the better time. In the simulator, each action you switch on empties the lungs.
6. **Send it** as a short English or Arabic message that works in any chat app.
7. **Compare four days.** If today is bad, it shows a better day to move to, and adds the new time to your calendar.
8. **Spot illness early.** Tick the signs you see, such as confusion or blue lips, to get how urgent it is and the first steps, from CDC NIOSH, MedlinePlus, the NHS and the American Heart Association. It sorts by urgency and does not diagnose.
9. **Save the plan as a link.** It reopens the same city, person and hours with the latest forecast, so a supervisor can check it every day. The plan sits after the `#`, which browsers do not send to the server.

It can also replay real past days back to September 2022, correct the forecast with a local sensor reading, and fall back to a saved real day if the API is down.

![The simulator, showing the inhaled dose falling with each action](docs/simulator.jpg)

![Inside the airway while the planned hours pass, with the inhaled dose counting up](docs/airway.jpg)

## Not shown in the video

The video covers the main parts. These also work on the live site:

- **Cold weather:** freezing hours are rated too, with Environment Canada's wind chill bands. Try Yakutsk.
- **Try a day it can fix:** when no hour or day in the forecast is good, this button opens a real day where moving the time works.
- **Save the plan as a link:** it reopens the same city, person and hours with the latest forecast.
- **Comparison table:** how ClearHour differs from the AirNow app and the OSHA-NIOSH heat app.
- **Local sensor:** enter a nearby PM2.5 reading to correct the forecast.

## How it is different

Good free tools already rate the air or the heat. By their official pages (read on 1 January 2027), the [AirNow app](https://www.airnow.gov/airnow-mobile-app) shows current and forecast air quality, and the [OSHA-NIOSH heat app](https://www.cdc.gov/niosh/heat-stress/communication-resources/app.html) shows an hourly heat index with precautions, so a worker can compare the hours. ClearHour joins heat and air, picks the start for the whole shift, estimates the dust breathed in, and puts a number on each protective action. Neither page lists those. Other apps may offer some of them.

## Does it help? A full-year test

`npm run backtest` downloads real hourly data and runs the app's own planner on every day from 1 December 2025 to 30 November 2026, in eight cities, for the four people in the app's menu: 11,648 plans. Each person's default time is compared with ClearHour's choice.

| | Hours rated Avoid | PM2.5 breathed in |
| --- | --- | --- |
| Usual time | 21,679 | baseline |
| ClearHour, knowing that day's data (best case) | 15,164 (**30% fewer**) | 20% less* |
| ClearHour, choosing with only the day before's data (crude forecast) | 16,760 (**23% fewer**) | 8% less* |

\* The PM2.5 result depends heavily on two cities where the model looks unreliable. In Riyadh it averaged 148 µg/m³ of PM2.5 over the test year, against 48 over 2001–2023 in a published study using another dataset ([Munir et al., 2025](https://doi.org/10.3390/atmos16040463)), and it rose about fivefold between 2023 and 2026. We found this after the first run. Without Riyadh and Jeddah, Avoid hours fall by **41%** (32% with the day before's data), but PM2.5 breathed in falls by only **7%**, and rises 2% with the day before's data. All eight cities stay in the table because they were chosen in advance.

What it does not fix:

- On 38% of days even the best start had an Avoid hour. In Riyadh that was nearly every day, mostly because of PM10 dust and heat.
- On 19% of days the advice meant breathing in **more** PM2.5, to escape worse heat or another pollutant. Over the year this made the Cairo delivery rider's dose 4% higher.
- It measures ratings and exposure, not illness. The "usual" times are our own defaults, and the data is modelled, not from street sensors.

The Saudi midday ban is left out of the test, so obeying the law is not counted as a benefit. Results for every city and person are in `src/data/backtest.json`.

## Run it

You need Node.js 24. There are no API keys and no environment variables.

```bash
npm ci
npm run dev        # http://localhost:3000
```

| Command | What it does |
| --- | --- |
| `npm test` | Runs the 70 unit tests |
| `npm run typecheck` | Checks types |
| `npm run lint` | Runs ESLint |
| `npm run backtest` | Repeats the full-year test (downloads about 5 MB once) |
| `npm run build` | Writes the static site to `out/` |

**Deploy:** in the GitHub repository, open Settings, Pages, and set Source to "GitHub Actions". Each push to `main` then tests and publishes the site.

## How it works

```mermaid
flowchart LR
  A[City search<br/>Open-Meteo geocoding] --> C[openmeteo.ts<br/>merge by local hour]
  B[Hourly air and weather<br/>Open-Meteo, CAMS] --> C
  P[Profile and plan] --> D
  C --> D[science.ts<br/>rate each hour]
  D --> E[planner.ts<br/>try every start time]
  E --> F[Best window]
  F --> R[3D lungs<br/>light, storm, sand level]
  F --> G[Simulator]
  F --> H[Shift card, EN and AR]
  S[sources.ts<br/>citations] --> I[Evidence drawer]
```

Everything runs in the browser. There is no server, account, database or tracking.

- **Air rating:** PM2.5 uses the EPA 2024 breakpoints. PM10 and ozone use Open-Meteo's US AQI. The worst one counts.
- **Heat rating:** the US National Weather Service heat index, plus up to 15 °F in direct sun.
- **Cold rating:** at 0 °C and below, Environment Canada's wind chill. Take care from -10 and Avoid from -28, where bare skin can freeze in 10 to 30 minutes. Using its bands as our two cut-offs is our choice.
- **Verdict:** the stricter of the two. Sensitive groups get AirNow's stricter advice. Saudi midday ban hours are always Avoid for outdoor workers.
- **Best window:** fewest Avoid hours, then fewest Take care hours, then lowest dose. A test compares this with brute force over 200 random days.
- **Dose:** `PM2.5 (µg/m³) × air breathed (m³/min) × minutes × share not blocked`

```text
src/
  app/                 layout, page, theme, icon
  components/
    ClearHour.tsx      main screen and state
    Stage.tsx          full-page 3D scene and scroll story
    HourDock.tsx       24-hour scrubber over the scene
    CitySearch.tsx     keyboard-friendly city search
    ProfileForm.tsx    who is going out, and the plan
    DayRibbon.tsx      24-hour chart and table
    Simulator.tsx      intervention simulator
    YearTest.tsx       results of the full-year test
    ShiftCard.tsx      message to copy or share
    EvidenceDrawer.tsx method, limits and sources
    VerdictBadge.tsx   Go, Take care, Avoid
  scene/
    world.ts           dunes, sky, storm, glass, airway and post-processing (three.js)
    lungs.ts           lung shells, branching airway tree and visitor, built in code
    glsl.ts            shared shader code
    shots.ts           camera positions along the scroll
  lib/
    science.ts         thresholds and exposure maths
    openmeteo.ts       data client
    planner.ts         window finder and simulator model
    presets.ts         the four people in the menu
    card.ts            English and Arabic message
    sources.ts         every citation used in the app
    *.test.ts          unit tests
  data/                one saved real day, and the full-year test results
scripts/backtest.mjs   the full-year test
```

## Limits

- It compares choices. It does not predict anyone's illness, and it does not claim any dose is safe.
- The global air model has cells about 45 km wide, so a busy road or building site can be much worse. A local sensor reading corrects PM2.5.
- Dust in Saudi cities may read too high (see the full-year test). The app says so there.
- The AQI is defined for 24-hour averages. ClearHour uses its limits on hourly values as a screening signal.
- The dose covers PM2.5 only. Breathing rates are group averages.
- The 50% default for an N95 without a fit test and the 45% default for an air cleaner are our assumptions. Both can be changed, within limits taken from the sources.
- It does not know whether someone is used to the heat, or what heavy clothing adds.
- The Arabic message was machine-drafted and needs review by a fluent speaker.
- Wind, dust and entrance motion follow the device setting for reduced motion. Scrolling is always smoothed. The play and pause button overrides it and is remembered in the browser.
- The 3D scene is an illustration. The storm follows PM2.5 on a log scale but is not a visibility forecast. The sand level is proportional to the dose; real particles are far too small to see and do not pile up like this.
- It has not been tested with real workers or patients.

This is an educational tool, not medical advice.

## AI disclosure

Claude Opus 5.6 (Anthropic), used through Claude Code, wrote most of the code, tests, interface text and documentation in this repository, and helped find and check the sources. The project was started from an empty folder during the hackathon, and commits made with Claude carry a `Co-Authored-By` line. The app itself contains no AI model: its results come from the published thresholds and formulas listed below.

## Sources

1. [Final Updates to the Air Quality Index (AQI) for Particulate Matter](<https://www.epa.gov/system/files/documents/2024-02/pm-naaqs-air-quality-index-fact-sheet.pdf>). US Environmental Protection Agency, 2024. PM2.5 category breakpoints: 9.0, 35.4, 55.4, 125.4 and 225.4 µg/m³.
2. [Air Quality Guide for Particle Pollution](<https://document.airnow.gov/air-quality-guide-for-particle-pollution.pdf>). AirNow, US EPA, 2023. Who counts as sensitive, and the Go, Take care and Avoid advice for each AQI category.
3. [WHO global air quality guidelines, Table 3.26](<https://www.ncbi.nlm.nih.gov/books/NBK574591/table/ch3.tab26/>). World Health Organization, 2021. Reference air for the dose comparison: 15 µg/m³ PM2.5 (24-hour level).
4. [Ambient (outdoor) air pollution fact sheet](<https://www.who.int/news-room/fact-sheets/detail/ambient-(outdoor)-air-quality-and-health>). World Health Organization, 2026. Scale of the problem: 4.5 million premature deaths in 2023; 99% of people live above WHO guideline levels.
5. [Ambient Particulate Air Pollution and Daily Mortality in 652 Cities (Liu et al.)](<https://doi.org/10.1056/NEJMoa1817364>). New England Journal of Medicine, 2019. Why single days matter: daily deaths rose 0.68% (95% CI 0.59–0.77) per 10 µg/m³ of PM2.5.
6. [Short-term air pollution and asthma emergency visits and admissions: meta-analysis (Zheng et al.)](<https://doi.org/10.1371/journal.pone.0138146>). PLOS ONE, 2015. Why asthma is flagged: relative risk 1.023 (95% CI 1.015–1.031) per 10 µg/m³ of PM2.5; 1.025 in children.
7. [Respiratory Effects of Exposure to Diesel Traffic in Persons with Asthma (McCreanor et al.)](<https://doi.org/10.1056/NEJMoa071535>). New England Journal of Medicine, 2007. Evidence that changing exposure changes lungs: a 2-hour walk on a busy street cut FEV1 by up to 6.1% in adults with asthma, significantly more than the same walk in a park.
8. [The Effects of Coexposure to Extremes of Heat and Particulate Air Pollution on Mortality in California (Rahman et al.)](<https://doi.org/10.1164/rccm.202204-0657OC>). American Journal of Respiratory and Critical Care Medicine, 2022. Why heat and air are planned together: deaths rose 6.1% on extreme heat days, 5.0% on extreme PM2.5 days, and 21.0% (95% CI 6.6–37.3) when both hit.
9. [What is the heat index?](<https://www.weather.gov/ama/heatindex>). US National Weather Service, Accessed 2026. Heat index regression, the 80, 90, 103 and 125 °F categories, and the up to 15 °F direct sun increase.
10. [The Heat Index Equation](<https://www.wpc.ncep.noaa.gov/html/heatindex_equation.shtml>). NOAA Weather Prediction Center, Accessed 2026. Simple formula for milder conditions and the low and high humidity adjustments.
11. [Heat Injury and Illness Prevention in Outdoor and Indoor Work Settings (proposed rule)](<https://www.federalregister.gov/d/2024-14824>). US Occupational Safety and Health Administration, 2024. Heat index triggers of 80 °F and 90 °F, and a 15-minute rest break every 2 hours at the higher one. This is a proposed US rule, not a law.
12. [Heat stress: recommendations](<https://www.cdc.gov/niosh/heat-stress/recommendations/index.html>). CDC / NIOSH, 2026. Water: 1 cup (8 oz) every 15–20 minutes for moderate activity under 2 hours in heat, and no more than 6 cups an hour.
13. [WHO, WMO issue new report and guidance on workplace heat stress](<https://www.who.int/news/item/22-08-2025-who-wmo-issue-new-report-and-guidance-to-protect-workers-from-increasing-heat-stress>). World Health Organization / WMO, 2025. Who is affected: more than 2.4 billion workers exposed to excessive heat and over 22.85 million injuries a year.
14. [Midday work ban under direct sunlight](<https://hrsd.gov.sa/en/media-center/news/100620246>). Saudi Ministry of Human Resources and Social Development, 2024. Outdoor workers in Saudi Arabia: 12:00–15:00 is blocked from 15 June to 15 September.
15. [Exposure Factors Handbook, Chapter 6: Inhalation Rates, Table 6-2](<https://www.epa.gov/sites/production/files/2015-09/documents/efh-chapter06.pdf>). US Environmental Protection Agency, 2011. Average air breathed per minute for each age group and effort level.
16. [Modeling the Residential Infiltration of Outdoor PM2.5 in MESA Air (Allen et al.)](<https://doi.org/10.1289/ehp.1104447>). Environmental Health Perspectives, 2012. Going indoors is not zero exposure: on average 62% (SD 21%) of outdoor PM2.5 got into US homes.
17. [Contextual Factors That Impact the Performance of Portable Air Cleaners: A Critical Review](<https://doi.org/10.1021/acs.est.5c12929>). Environmental Science & Technology, 2026. Range allowed for the air cleaner slider: average indoor PM2.5 reductions of 6.3–82.7% across 41 randomized home trials.
18. [Assigned Protection Factors for the Revised Respiratory Protection Standard](<https://www.osha.gov/sites/default/files/publications/3352-APF-respirators.pdf>). US Occupational Safety and Health Administration, 2009. Upper limit for the mask slider: a protection factor of 10 (90% less) for fit-tested half masks, including filtering facepieces.
19. [Wildfire Smoke Course: Strategies to Reduce Exposure Outdoors](<https://www.epa.gov/wildfire-smoke-course/strategies-reduce-exposure-outdoors>). US Environmental Protection Agency, Accessed 2026. Mask cautions: surgical and dust masks do not work for smoke, respirators do not fit very young children, and they can add to heat illness risk.
20. [Open-Meteo weather, air quality and geocoding APIs](<https://open-meteo.com/en/docs/air-quality-api>). Open-Meteo, using Copernicus CAMS air quality data, Live. All hourly PM2.5, PM10, ozone, temperature, humidity and wind values. Licensed CC BY 4.0.
21. [Variability and Trends of PM2.5 Across Different Climatic Zones in Saudi Arabia (Munir et al.)](<https://doi.org/10.3390/atmos16040463>). Atmosphere, 2025. Check on the live model: Riyadh's PM2.5 averaged 47.58 µg/m³ over 2001–2023 in a different dataset (MERRA-2).
22. [Wind chill and the Wind Chill Index](<https://www.canada.ca/en/services/environment/weather/severeweather/wind-chill-index.html>). Environment and Climate Change Canada, 2025. Cold risk bands. At a wind chill of -28 to -39, bare skin can freeze in 10 to 30 minutes. Our wind chill formula is checked against the values on this page.
23. [Heat-related Illnesses](<https://www.cdc.gov/niosh/heat-stress/about/illnesses.html>). CDC NIOSH, 2026. Signs and first aid for heat stroke, heat exhaustion and muscle breakdown (rhabdo).
24. [Cold-related Illnesses in Workers](<https://www.cdc.gov/niosh/cold-stress/about/related-illness.html>). CDC NIOSH, 2026. Signs and first aid for hypothermia and frostbite.
25. [Signs of an asthma attack](<https://medlineplus.gov/ency/patientinstructions/000062.htm>). MedlinePlus, US National Library of Medicine, 2026. Early signs of an asthma attack, and the danger signs that need an emergency call.
26. [Asthma: how to treat an asthma attack](<https://www.nhs.uk/conditions/asthma/>). NHS, 2026. First steps in an asthma attack: sit up straight, use a reliever inhaler, and when to call for help.
27. [Warning Signs of a Heart Attack](<https://www.heart.org/en/health-topics/heart-attack/warning-signs-of-a-heart-attack>). American Heart Association, 2024. Chest pain or pressure means calling the emergency number.

Weather data by [Open-Meteo.com](https://open-meteo.com/), CC BY 4.0. Air quality data from the Copernicus Atmosphere Monitoring Service (CAMS ENSEMBLE and global forecasts).

Open-source libraries: Next.js, React, Tailwind CSS, three.js, Lenis, Lucide icons and Vitest. Fonts: Archivo and Climate Crisis. The 3D models are generated by the code in `src/scene`; no model files or images were imported.

## Licence

[MIT](LICENSE)
