# desktop-wakatime

Desktop system tray app for automatic time tracking and metrics generated from your app usage activity.

## Install

https://wakatime.com/desktop

## Usage

Keep the app running in your system tray, and your app usage will show on your [WakaTime dashboard][dashboard].

### GNOME Wayland

Window tracking requires the `x-win@miniben90.org` GNOME Shell extension and `gdbus` (provided by GLib on GNOME systems)

On first launch, choose **Install extension** when prompted, then log out and log back in so GNOME can discover it
Start WakaTime again and choose **Enable extension** to begin tracking
If the extension is already enabled, no setup is needed

Choosing **Later** keeps WakaTime open with tracking paused, restart WakaTime to resume setup
If setup fails, check the extension in the GNOME Extensions app for compatibility or load errors
Other Wayland compositors are not supported by this integration, use an X11 session instead

## Local Development Setup

```shell
git clone git@github.com:wakatime/desktop-wakatime.git
cd desktop-wakatime
npm i
npm run dev
```

Run the window-tracking regression tests with `npm test`

## Generate Release

To create a release build for the platform you are currently using, run the following command:

```shell
npm run build
```

Once the build completes, you will find the installer file at the following path:

```shell
/release/wakatime-[Platform]-[Arch].[Extension]
```

## Supported Apps

Before requesting support for a new app, first check the [list of supported apps][supported apps].

## Contributing

Pull requests and issues are welcome!
See [Contributing][contributing] for more details.

Made with :heart: by the WakaTime Team.

[api key]: https://wakatime.com/api-key
[dashboard]: https://wakatime.com/
[supported apps]: https://github.com/wakatime/desktop-wakatime/blob/80fba053a1334f22f08c4d0b069be4951d15de95/electron/watchers/apps.ts#L3
[contributing]: CONTRIBUTING.md
