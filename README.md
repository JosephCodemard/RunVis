# RunVis

Turn a run or walk into a 3D flythrough video, entirely in your browser.

**[Open RunVis →](https://josephcodemard.github.io/RunVis/)**

![RunVis playing a demo run over 3D buildings and parkland](docs/screenshot.jpg)

## About

This is just a little personal project, made to create animations of my own runs. AI (Claude Code) was used to
rebuild and test it, so treat it accordingly: it comes with no guarantees.

Found a bug, or have an idea? Feel free to
[open an issue](https://github.com/JosephCodemard/RunVis/issues) with problems, improvements or feature requests.

## Features

- Opens **GPX, TCX and FIT** files (Strava, Garmin, Coros, Apple Watch and others)
- 3D terrain and buildings, with a runner that moves at your relative pace
- Tail coloured by pace, heart rate, elevation or gradient
- **Follow**, **Smart pan** (swings round hills), **Orbit** and **Overhead** cameras
- Exports **MP4** from 10 seconds to 3 minutes in 9:16, 4:5, 1:1 or 16:9
- Optional stats, a graph of up to two measures, place name and the weather at the time
- Light and dark themes, on desktop and phone

No account, no API key and no server: your activity file is never uploaded.

## Getting your file

- **Strava (website):** open the activity → **•••** → *Export Original* or *Export GPX*.
- **Apple Watch:** Health app → your picture → *Export All Health Data*, unzip it and pick a file from
  `workout-routes/`. These files may not include heart rate.

## Website or full version

| | [Website](https://josephcodemard.github.io/RunVis/) | Downloaded |
|---|:---:|:---:|
| Styled map and soft satellite imagery | ✓ | ✓ |
| Sharp satellite imagery (Esri) | – | ✓ |
| Location name | type it in | found automatically, or type it |
| Everything else | ✓ | ✓ |

The website leaves out two services because of their terms: Esri's imagery needs an account, and
[Nominatim](https://operations.osmfoundation.org/policies/nominatim/) discourages use by apps. A copy you run
yourself includes both, for your own occasional, non-commercial use. Check those terms still suit what you do.

## Run the full version

You need [Node.js](https://nodejs.org) 22.18 or newer.

```sh
git clone https://github.com/JosephCodemard/RunVis.git
cd RunVis
npm install
npm run dev        # then open the address it prints
```

## Using it

- Space plays and pauses; the arrow keys step through.
- Drag the map to look around; **Recentre** returns to the automatic camera.
- Keep the tab visible while a video renders.
- Video export needs a current browser, over `https://` or on `localhost`.

## Privacy

Your file is read on your device. Map tiles come from the services below, which can see roughly which area you
are viewing. If you switch on weather (or, in the full version, automatic location), the start position, rounded
to about 1 km, is sent to that service. Use **Advanced → Hide start and finish** before sharing a video.

## Data and credits

| Data | Provider and terms |
|---|---|
| Roads, water, buildings | [OpenFreeMap](https://openfreemap.org), © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, © [OpenMapTiles](https://openmaptiles.org) |
| Terrain | [Mapterhorn and its sources](https://mapterhorn.com/attribution) |
| Satellite | [EOxCloudless](https://cloudless.eox.at) by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2016 & 2017), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Sharp satellite (full version) | Esri World Imagery, subject to [Esri's terms](https://developers.arcgis.com/documentation/terms-of-use/) |
| Weather | [Open-Meteo](https://open-meteo.com), [free for non-commercial use](https://open-meteo.com/en/terms), CC BY 4.0 |
| Place names (full version) | [Nominatim](https://operations.osmfoundation.org/policies/nominatim/), © OpenStreetMap contributors |

Credits are drawn into exported videos. Please leave them there.

## Development

```sh
npm test                  # unit tests
npm run test:e2e          # browser tests (needs Google Chrome and a network connection)
npm run test:e2e:public   # checks the website build
npm run build             # full version, into dist/
npm run build:public      # website version, into dist/
npm run samples           # synthetic example files, into samples/
```

Pushing to `main` publishes the website through GitHub Actions.

## Licence

The code is [MIT licensed](LICENSE). Map data, imagery and weather have their own terms, listed above.

Built with [MapLibre GL JS](https://maplibre.org), [Mediabunny](https://mediabunny.dev), React and Vite.
