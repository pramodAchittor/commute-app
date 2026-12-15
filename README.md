# Commute

A responsive web app that answers "how do I get to work right now?" or "how do I get there by 8?" with your top 3 options, combining drive, BART and walk.

## What it does

- **First trip**. Under **Saved places**, tap **Home** or **Work**, enter an address and choose **Find**. You can also use **Import setup link**.
- **Where to?** Choose a saved place, swap the start and destination, or type `work by 8`, `home now`, `work at 7:15 tomorrow`, `arrive tomorrow 5:30 pm to home`, `home 6pm friday`.
- **When**: Leave now, Leave at a time, or Arrive by a time.
- **Options considered** for Home → Work:
  - Drive to any BART station along the corridor (Warm Springs, Fremont, Union City, South Hayward, Hayward, Bay Fair, San Leandro, Coliseum, Fruitvale, Lake Merritt, West Oakland, downtown Oakland…), park, take BART, walk to the office.
  - Drive all the way, always computed and ranked against the BART options. Shown as a comparison line when it doesn't make the top 3.
- **Ranking**: Leave now / Leave at → earliest arrival. Arrive by → latest you can leave. The same train boarded at different stations counts as one option ("Same train also boards at Fremont, leave 7:37"), so the top 3 are three real choices.
- **Trip home**: tap **Taking this** in the morning and the app remembers which station your car is at, then plans the evening around that station: walk to BART, train, 3 min to the car, drive home.
- **On a train, live ETA**: open the **On a train** tab (a green dot on it means a ride you tapped **Taking this** on is under way). It works out which train you're on from where you got on and when (the train you tapped **Taking this** on, or a guess from your places, which you can change). It finds that train in BART's route timetable, then spots it on the live departure boards at the next stops ahead. That gives how late it's actually running, and the app turns it into your arrival at the station, any transfer (warns if you'll miss it and gives the next train), and the time you reach the door after the walk or drive. It shows "Live" when the train was found on a board and "Schedule only" when it wasn't. It refreshes every 45 s and opens by itself if you launch the app mid-ride.
- **Compare routes**. On larger screens, **Trip details** stays beside the results. On a phone, tap **Change** to edit a route or the two arrows beside it to reverse the trip. Tap the active navigation tab to return to the top. The planner updates as you make changes. Expand **Details** for steps and fares, or open another option to compare it.
- **Follow a trip**. **Live board** opens the first station’s departures. Choosing **Taking this** for a trip leaving within the hour also opens the board. Select **Track this train** to see your ETA in **On a train**.
- **Live data**: BART schedules and real-time departures (shows "leaves in 4 min · running 3 min late") and BART service advisories.

## At a station

Tap **At a station** (or long-press the home-screen icon on Android → Station). Once you've allowed location with **Locate me**, the app opens this view on its own whenever you're within about 350 m of a BART station. You can turn that off in Settings.

- **Your station**. **Locate me** finds the nearest one, and the app remembers the last one you used.
- **Going to**: the default is smart. At a station near Work it assumes Home, otherwise Work.
- **Get off at**: for Work, your preferred station for that place, else the nearest. For Home, the station your car is at today (from "Taking this" in the morning), then your preferred park-and-ride station, then other corridor stations.
- **Your trains**: live countdowns for trains that get you there. Each one shows line, platform, number of cars, whether it's running late, direct or "change at Bay Fair to the Orange line", arrival at your stop, and arrival at the door (walk, or 3 min to the car plus the drive). Later trains come from the schedule and are marked "sched".
- **Not your train**: everything else leaving this station soon, so you know which trains to let go.
- Refreshes every 30 seconds while open. Plan cards also have a **Live board** button that jumps here for that trip's first train.


## Drive times

- **Default, no setup**: road time from OpenStreetMap routing (OSRM), times a weekday traffic curve (heavier northbound in the morning and southbound in the evening). Adjust estimates with **Traffic multiplier** in Settings.
- **Live traffic (recommended)**: paste a Google Maps JavaScript API key into Settings. Drive legs then use Google's live traffic. Setup:
  1. Go to console.cloud.google.com, create a project, enable **Maps JavaScript API**.
  2. Create an API key and restrict it to **HTTP referrers** = your app's URL.
  3. Paste it in Settings → Live traffic. It's stored only on your phone.

## Files

| File | What |
|---|---|
| `index.html` | App markup, controls and JavaScript |
| `app.css` | Responsive layout, light and dark themes |
| `bay.svg` | Bay Area illustration |
| `manifest.webmanifest`, `icon-*.png` | Home-screen install |
| `sw.js` | Offline app shell (live data always comes from the network) |
| `SETUP-LINK.txt` | Your personal link to load your addresses (git-ignored, don't publish) |

No addresses are in the code. Favorites live in the phone's browser storage.

## Hosting

Any static HTTPS host works, because the app calls BART, OSRM and OpenStreetMap directly from the phone (all three allow it). Options:

- **GitHub Pages**: push this folder to a repo on your personal account, then Settings → Pages → deploy from `main`.
- **Netlify Drop**: drag this folder onto app.netlify.com/drop.

Then on your iPhone: open the URL in Safari → Share → **Add to Home Screen**. Open the link in `SETUP-LINK.txt` once to load your places.

## Settings worth knowing

- Park + walk to platform (default 5 min)
- Parking at destination when driving all the way (default 10 min)
- Walking speed
- Stations to exclude (for example, if a lot is usually full by the time you'd get there)
- Preferred station for each place: a park-and-ride lot for Home (for example Warm Springs, where you get a seat) and the station you walk to for Work (for example Montgomery). Preferred options rank about 10 minutes ahead and show a "Preferred" badge.
- Copy setup link: moves your favorites to another device

## Eval

`node eval/run.mjs` runs every question in `eval/cases.json` through the real app code with live BART and drive-time data, and checks each plan: the question is read as the right mode, day and time; there are enough options; nothing leaves before a leave-at time or arrives after an arrive-by time; steps are in order; nobody is sent on a long extra drive to save a few minutes. It reads your places from `SETUP-LINK.txt` (or a setup link in `COMMUTE_SETUP`). Add a line to `cases.json` for any bug you hit, then run `node eval/run.mjs "part of the question"` to try just that case. Exit code 1 means a failure.
